import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import axios from 'axios';
import app from '../app.js';
import { SUPPORTED_LANGUAGES } from '../config/languages.js';
import { analyzeCodeComplexity, verifyComplexityParity } from '../services/complexityService.js';
import { validateAiResponseStructure } from '../services/validatorService.js';

describe('complexityService static analysis across supported languages', () => {
  it('verifies parity across all five built-in Fibonacci sample snippets', () => {
    const pySample = SUPPORTED_LANGUAGES.find((l) => l.id === 'python').sampleCode;
    for (const lang of SUPPORTED_LANGUAGES) {
      const analysis = analyzeCodeComplexity(lang.sampleCode, lang.id);
      assert.equal(analysis.time, 'O(n)', `${lang.id} sample should estimate O(n) time`);
      assert.equal(analysis.space, 'O(n)', `${lang.id} sample should estimate O(n) space`);
      assert.equal(analysis.maxLoopDepth, 1, `${lang.id} sample should have loop depth 1`);

      if (lang.id !== 'python') {
        const parity = verifyComplexityParity({
          sourceCode: pySample,
          sourceLanguage: 'python',
          targetCode: lang.sampleCode,
          targetLanguage: lang.id
        });
        assert.equal(parity.status, 'verified', `python -> ${lang.id} sample parity should verify`);
        assert.equal(parity.timeMatch, true);
        assert.equal(parity.spaceMatch, true);
      }
    }
  });

  it('ignores loops and keywords inside comments and string literals', () => {
    const pyCode = `
# for i in range(100): while True:
def greet(name):
    msg = "for x in items: while looping:"
    return msg + name
`;
    const jsCode = `
/* for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) {} } */
function greet(name) {
  const msg = "while (true) { for (;;) {} }";
  return msg + name;
}
`;
    const parity = verifyComplexityParity({
      sourceCode: pyCode,
      sourceLanguage: 'python',
      targetCode: jsCode,
      targetLanguage: 'javascript'
    });
    assert.equal(parity.source.time, 'O(1)');
    assert.equal(parity.target.time, 'O(1)');
    assert.equal(parity.status, 'verified');
  });

  it('detects O(log n) binary search halving loops accurately', () => {
    const pyBinarySearch = `
def binary_search(arr, target):
    low, high = 0, len(arr) - 1
    while low <= high:
        mid = (low + high) // 2
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1
`;
    const jsBinarySearch = `
function binarySearch(arr, target) {
  let low = 0, high = arr.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (arr[mid] === target) return mid;
    if (arr[mid] < target) low = mid + 1;
    else high = mid - 1;
  }
  return -1;
}
`;
    const parity = verifyComplexityParity({
      sourceCode: pyBinarySearch,
      sourceLanguage: 'python',
      targetCode: jsBinarySearch,
      targetLanguage: 'javascript'
    });
    assert.equal(parity.source.time, 'O(log n)');
    assert.equal(parity.target.time, 'O(log n)');
    assert.equal(parity.source.space, 'O(1)');
    assert.equal(parity.target.space, 'O(1)');
    assert.equal(parity.status, 'verified');
  });

  it('detects O(n^2) nested loops and O(n log n) sorting parity', () => {
    const pyNested = `
def pairs(arr):
    total = 0
    for i in range(len(arr)):
        for j in range(len(arr)):
            total += arr[i] + arr[j]
    return total
`;
    const javaNested = `
public class Pairs {
    public static int pairs(int[] arr) {
        int total = 0;
        for (int i = 0; i < arr.length; i++) {
            for (int j = 0; j < arr.length; j++) {
                total += arr[i] + arr[j];
            }
        }
        return total;
    }
}
`;
    const nestedParity = verifyComplexityParity({
      sourceCode: pyNested,
      sourceLanguage: 'python',
      targetCode: javaNested,
      targetLanguage: 'java'
    });
    assert.equal(nestedParity.source.time, 'O(n^2)');
    assert.equal(nestedParity.target.time, 'O(n^2)');
    assert.equal(nestedParity.status, 'verified');

    const pySort = `def sort_nums(a):\n    return sorted(a)`;
    const cppSort = `#include <algorithm>\n#include <vector>\nvoid sortNums(std::vector<int>& a) { std::sort(a.begin(), a.end()); }`;
    const sortParity = verifyComplexityParity({
      sourceCode: pySort,
      sourceLanguage: 'python',
      targetCode: cppSort,
      targetLanguage: 'cpp'
    });
    assert.equal(sortParity.source.time, 'O(n log n)');
    assert.equal(sortParity.target.time, 'O(n log n)');
  });

  it('flags time complexity mismatch when O(n) loop becomes O(n^2) nested loops', () => {
    const pyLinear = `
def has_dup(nums):
    seen = set()
    for x in nums:
        if x in seen:
            return True
        seen.add(x)
    return False
`;
    const jsQuadratic = `
function hasDup(nums) {
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      if (nums[i] === nums[j]) return true;
    }
  }
  return false;
}
`;
    const parity = verifyComplexityParity({
      sourceCode: pyLinear,
      sourceLanguage: 'python',
      targetCode: jsQuadratic,
      targetLanguage: 'javascript'
    });
    assert.equal(parity.status, 'mismatch');
    assert.equal(parity.timeMatch, false);
    assert.equal(parity.source.time, 'O(n)');
    assert.equal(parity.target.time, 'O(n^2)');
    assert.equal(parity.warnings.length >= 2, true);
  });

  it('flags branching recursion vs iterative O(n) mismatch and hash->tree warning', () => {
    const pyBranchingRec = `
def fib(n):
    if n <= 1:
        return n
    return fib(n - 1) + fib(n - 2)
`;
    const jsIterative = `
function fib(n) {
  if (n <= 1) return n;
  let a = 0, b = 1;
  for (let i = 2; i <= n; i++) {
    const c = a + b;
    a = b;
    b = c;
  }
  return b;
}
`;
    const recMismatch = verifyComplexityParity({
      sourceCode: pyBranchingRec,
      sourceLanguage: 'python',
      targetCode: jsIterative,
      targetLanguage: 'javascript'
    });
    assert.equal(recMismatch.source.time, 'O(2^n)');
    assert.equal(recMismatch.target.time, 'O(n)');
    assert.equal(recMismatch.status, 'mismatch');

    const pyDict = `def count_items(arr):\n    d = dict()\n    for x in arr:\n        d[x] = d.get(x, 0) + 1\n    return d`;
    const cppTreeMap = `#include <map>\n#include <vector>\nstd::map<int, int> countItems(const std::vector<int>& arr) {\n  std::map<int, int> d;\n  for (int x : arr) { d[x]++; }\n  return d;\n}`;
    const hashToTree = verifyComplexityParity({
      sourceCode: pyDict,
      sourceLanguage: 'python',
      targetCode: cppTreeMap,
      targetLanguage: 'cpp'
    });
    assert.equal(hashToTree.status, 'warning');
    assert.equal(
      hashToTree.warnings.some((w) => w.includes('sorted tree container')),
      true
    );
  });

  it('keeps validateAiResponseStructure backwards compatible with optional complexity', () => {
    const withoutComplexity = validateAiResponseStructure({
      convertedCode: 'console.log(1);'
    });
    assert.equal(withoutComplexity.complexity, null);

    const withComplexity = validateAiResponseStructure({
      convertedCode: 'console.log(1);',
      complexity: {
        sourceTime: 'O(1)',
        targetTime: 'O(1)',
        sourceSpace: 'O(1)',
        targetSpace: 'O(1)',
        explanation: 'Constant work.'
      }
    });
    assert.equal(withComplexity.complexity.targetTime, 'O(1)');
  });
});

describe('POST /api/v1/conversions complexityAnalysis integration', () => {
  let postMock;

  afterEach(() => {
    if (postMock) postMock.mock.restore();
  });

  it('includes complexityAnalysis in HTTP 200 conversion response', async () => {
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    try {
      postMock = mock.method(axios, 'post', async (_url, payload) => {
        const sysMsg = payload.messages?.[0]?.content || '';
        if (sysMsg.includes('algorithmic complexity auditor')) {
          return {
            data: {
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      sourceTime: 'O(n)',
                      targetTime: 'O(n)',
                      sourceSpace: 'O(1)',
                      targetSpace: 'O(1)',
                      preservesTime: true,
                      preservesSpace: true,
                      issues: [],
                      explanation: 'Both perform a single linear scan with constant extra space.'
                    })
                  }
                }
              ]
            }
          };
        }

        return {
          data: {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    convertedCode: 'function sumArr(arr) {\n  let total = 0;\n  for (const x of arr) total += x;\n  return total;\n}',
                    summary: 'Converted sumArr',
                    explanation: ['Iterates array once'],
                    warnings: [],
                    assumptions: [],
                    complexity: {
                      sourceTime: 'O(n)',
                      targetTime: 'O(n)',
                      sourceSpace: 'O(1)',
                      targetSpace: 'O(1)',
                      explanation: 'Single linear pass.'
                    },
                    confidence: 'high'
                  })
                }
              }
            ]
          }
        };
      });

      const res = await fetch(`http://127.0.0.1:${port}/api/v1/conversions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceLanguage: 'python',
          targetLanguage: 'javascript',
          sourceCode: 'def sum_arr(arr):\n    total = 0\n    for x in arr:\n        total += x\n    return total',
          apiKeys: [{ provider: 'groq', apiKey: 'gsk_TestKey123456' }]
        })
      });

      const json = await res.json();
      assert.equal(res.status, 200);
      assert.equal(json.data.complexityAnalysis.status, 'verified');
      assert.equal(json.data.complexityAnalysis.aiAudited, true);
      assert.equal(json.data.complexityAnalysis.source.time, 'O(n)');
      assert.equal(json.data.complexityAnalysis.target.time, 'O(n)');
      assert.equal(json.data.complexityAnalysis.target.aiTime, 'O(n)');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('auto-repairs complexity drift when initial AI output shifts O(n) to O(n^2)', async () => {
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    let conversionCalls = 0;
    try {
      postMock = mock.method(axios, 'post', async (_url, payload) => {
        const sysMsg = payload.messages?.[0]?.content || '';
        const userMsg = payload.messages?.[1]?.content || '';

        if (sysMsg.includes('algorithmic complexity auditor')) {
          const isSetBased = userMsg.includes('new Set()');
          return {
            data: {
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      sourceTime: 'O(n)',
                      targetTime: isSetBased ? 'O(n)' : 'O(n^2)',
                      sourceSpace: 'O(n)',
                      targetSpace: isSetBased ? 'O(n)' : 'O(1)',
                      preservesTime: isSetBased,
                      preservesSpace: isSetBased,
                      issues: isSetBased ? [] : ['Nested loop degrades time from O(n) to O(n^2)'],
                      explanation: isSetBased ? 'Preserves O(n) via Set.' : 'Drift detected.'
                    })
                  }
                }
              ]
            }
          };
        }

        conversionCalls++;
        if (conversionCalls === 1) {
          return {
            data: {
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      convertedCode:
                        'function hasDup(nums) {\n  for (let i = 0; i < nums.length; i++) {\n    for (let j = i + 1; j < nums.length; j++) {\n      if (nums[i] === nums[j]) return true;\n    }\n  }\n  return false;\n}',
                      summary: 'Quadratic duplicate check',
                      explanation: [],
                      warnings: [],
                      assumptions: [],
                      confidence: 'high'
                    })
                  }
                }
              ]
            }
          };
        }

        assert.equal(userMsg.includes('DETECTED COMPLEXITY ISSUES TO FIX'), true);
        return {
          data: {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    convertedCode:
                      'function hasDup(nums) {\n  const seen = new Set();\n  for (const x of nums) {\n    if (seen.has(x)) return true;\n    seen.add(x);\n  }\n  return false;\n}',
                    summary: 'Linear Set-based duplicate check',
                    explanation: ['Preserved O(n) time and O(n) space via Set'],
                    warnings: [],
                    assumptions: [],
                    complexity: {
                      sourceTime: 'O(n)',
                      targetTime: 'O(n)',
                      sourceSpace: 'O(n)',
                      targetSpace: 'O(n)',
                      explanation: 'Uses O(1) Set lookup per element.'
                    },
                    confidence: 'high'
                  })
                }
              }
            ]
          }
        };
      });

      const res = await fetch(`http://127.0.0.1:${port}/api/v1/conversions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceLanguage: 'python',
          targetLanguage: 'javascript',
          sourceCode:
            'def has_dup(nums):\n    seen = set()\n    for x in nums:\n        if x in seen:\n            return True\n        seen.add(x)\n    return False',
          apiKeys: [{ provider: 'groq', apiKey: 'gsk_TestKey123456' }]
        })
      });

      const json = await res.json();
      assert.equal(res.status, 200);
      assert.equal(conversionCalls, 2);
      assert.equal(json.data.convertedCode.includes('new Set()'), true);
      assert.equal(json.data.complexityAnalysis.status, 'verified');
      assert.equal(json.data.complexityAnalysis.aiAudited, true);
      assert.equal(json.data.complexityAnalysis.autoRepaired, true);
      assert.equal(json.data.complexityAnalysis.target.time, 'O(n)');
      assert.equal(json.data.complexityAnalysis.target.space, 'O(n)');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('catches semantic O(n^2) shift() regression via Gemini AI audit and auto-repairs to O(n) pointer queue', async () => {
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    let conversionCalls = 0;
    try {
      postMock = mock.method(axios, 'post', async (url, payload) => {
        assert.equal(url.includes('generativelanguage.googleapis.com'), true);
        const sysMsg = payload.systemInstruction?.parts?.[0]?.text || '';
        const userMsg = payload.contents?.[0]?.parts?.[0]?.text || '';

        const wrapGemini = (obj) => ({
          data: {
            candidates: [
              {
                content: {
                  parts: [{ text: JSON.stringify(obj) }]
                }
              }
            ]
          }
        });

        if (sysMsg.includes('algorithmic complexity auditor')) {
          const usesShift = userMsg.includes('.shift()');
          return wrapGemini({
            sourceTime: 'O(n)',
            targetTime: usesShift ? 'O(n^2)' : 'O(n)',
            sourceSpace: 'O(n)',
            targetSpace: 'O(n)',
            preservesTime: !usesShift,
            preservesSpace: true,
            issues: usesShift
              ? ['Array.shift() inside while loop costs O(n) per dequeue, degrading O(n) to O(n^2).']
              : [],
            explanation: usesShift
              ? 'popleft() is O(1) while Array.shift() is O(n).'
              : 'Index pointer preserves O(1) dequeue and O(n) total time.'
          });
        }

        conversionCalls++;
        if (conversionCalls === 1) {
          return wrapGemini({
            convertedCode:
              'function processQueue(items) {\n  const q = [...items];\n  const out = [];\n  while (q.length > 0) {\n    out.push(q.shift());\n  }\n  return out;\n}',
            summary: 'Queue processing with shift',
            explanation: [],
            warnings: [],
            assumptions: [],
            confidence: 'high'
          });
        }

        assert.equal(userMsg.includes('Array.shift()'), true);
        return wrapGemini({
          convertedCode:
            'function processQueue(items) {\n  const q = [...items];\n  const out = [];\n  let head = 0;\n  while (head < q.length) {\n    out.push(q[head++]);\n  }\n  return out;\n}',
          summary: 'Queue processing with index pointer',
          explanation: ['Uses index pointer for O(1) dequeue'],
          warnings: [],
          assumptions: [],
          confidence: 'high'
        });
      });

      const res = await fetch(`http://127.0.0.1:${port}/api/v1/conversions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceLanguage: 'python',
          targetLanguage: 'javascript',
          sourceCode:
            'from collections import deque\ndef process_queue(items):\n    q = deque(items)\n    out = []\n    while q:\n        out.append(q.popleft())\n    return out',
          apiKeys: [{ provider: 'gemini', apiKey: 'AIzaTestKey123456' }]
        })
      });

      const json = await res.json();
      assert.equal(res.status, 200);
      assert.equal(conversionCalls, 2);
      assert.equal(json.data.convertedCode.includes('head++'), true);
      assert.equal(json.data.complexityAnalysis.status, 'verified');
      assert.equal(json.data.complexityAnalysis.aiAudited, true);
      assert.equal(json.data.complexityAnalysis.autoRepaired, true);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('skips AI complexity audit cleanly when verifyComplexity is false', async () => {
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    let callCount = 0;
    try {
      postMock = mock.method(axios, 'post', async () => {
        callCount++;
        return {
          data: {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    convertedCode: 'function sumArr(arr) {\n  let total = 0;\n  for (const x of arr) total += x;\n  return total;\n}',
                    summary: 'Converted sumArr',
                    explanation: [],
                    warnings: [],
                    assumptions: [],
                    confidence: 'high'
                  })
                }
              }
            ]
          }
        };
      });

      const res = await fetch(`http://127.0.0.1:${port}/api/v1/conversions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceLanguage: 'python',
          targetLanguage: 'javascript',
          sourceCode: 'def sum_arr(arr):\n    total = 0\n    for x in arr:\n        total += x\n    return total',
          settings: { verifyComplexity: false },
          apiKeys: [{ provider: 'groq', apiKey: 'gsk_TestKey123456' }]
        })
      });

      const json = await res.json();
      assert.equal(res.status, 200);
      assert.equal(callCount, 1);
      assert.equal(json.data.complexityAnalysis.status, 'verified');
      assert.equal(json.data.complexityAnalysis.aiAudited, false);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('uses AI complexity calculation directly for Java HashMap -> Python dict Two Sum without false O(1) space mismatch', async () => {
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    try {
      postMock = mock.method(axios, 'post', async (_url, payload) => {
        const sysMsg = payload.systemInstruction?.parts?.[0]?.text || '';
        const wrapGemini = (obj) => ({
          data: {
            candidates: [
              {
                content: {
                  parts: [{ text: JSON.stringify(obj) }]
                }
              }
            ]
          }
        });

        if (sysMsg.includes('algorithmic complexity auditor')) {
          return wrapGemini({
            sourceTime: 'O(n)',
            targetTime: 'O(n)',
            sourceSpace: 'O(n)',
            targetSpace: 'O(n)',
            preservesTime: true,
            preservesSpace: true,
            issues: [],
            explanation: 'Both implementations use a hash-based map with O(n) time and O(n) auxiliary space.'
          });
        }

        return wrapGemini({
          convertedCode:
            'def two_sum(nums, target):\n    num_map = {}\n    for i, num in enumerate(nums):\n        complement = target - num\n        if complement in num_map:\n            return [num_map[complement], i]\n        num_map[num] = i\n    return []',
          summary: 'Converted Two Sum from Java to Python',
          explanation: ['Replaced HashMap with Python dict'],
          warnings: [],
          assumptions: [],
          complexity: {
            sourceTime: 'O(n)',
            targetTime: 'O(n)',
            sourceSpace: 'O(n)',
            targetSpace: 'O(n)',
            explanation: 'Single pass with dictionary lookup.'
          },
          confidence: 'high'
        });
      });

      const javaTwoSum = `
import java.util.*;
public class Solution {
    public int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> map = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int complement = target - nums[i];
            if (map.containsKey(complement)) {
                return new int[] { map.get(complement), i };
            }
            map.put(nums[i], i);
        }
        return new int[] {};
    }
}`;

      const res = await fetch(`http://127.0.0.1:${port}/api/v1/conversions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceLanguage: 'java',
          targetLanguage: 'python',
          sourceCode: javaTwoSum,
          apiKeys: [{ provider: 'gemini', apiKey: 'AIzaTestKey123456' }]
        })
      });

      const json = await res.json();
      assert.equal(res.status, 200);
      assert.equal(json.data.complexityAnalysis.status, 'verified');
      assert.equal(json.data.complexityAnalysis.spaceMatch, true);
      assert.equal(json.data.complexityAnalysis.source.time, 'O(n)');
      assert.equal(json.data.complexityAnalysis.source.space, 'O(n)');
      assert.equal(json.data.complexityAnalysis.target.time, 'O(n)');
      assert.equal(json.data.complexityAnalysis.target.space, 'O(n)');
      assert.equal(json.data.complexityAnalysis.warnings.length, 0);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
