/**
 * Deterministic static complexity & structural parity analyzer for Python, Java,
 * JavaScript, C, and C++. Runs without executing user code.
 */

const CONTROL_KEYWORDS = new Set([
  'if',
  'else',
  'elif',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'catch',
  'try',
  'finally',
  'with',
  'return',
  'throw',
  'sizeof',
  'typeof',
  'delete',
  'new'
]);

/**
 * Strips comments and string literal contents while preserving newlines and indentation.
 */
export const stripCommentsAndStrings = (code, language) => {
  const lang = (language || '').toLowerCase();
  const out = [];
  let inSingle = false;
  let inDouble = false;
  let inTripleSingle = false;
  let inTripleDouble = false;
  let inTemplate = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const prev = i > 0 ? code[i - 1] : '';
    const next = i < code.length - 1 ? code[i + 1] : '';
    const next2 = i < code.length - 2 ? code[i + 2] : '';

    if (ch === '\n') {
      inLineComment = false;
      if (!inTripleSingle && !inTripleDouble && !inTemplate && !inBlockComment) {
        inSingle = false;
        inDouble = false;
      }
      out.push('\n');
      continue;
    }

    if (inLineComment) {
      out.push(' ');
      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        out.push(' ', ' ');
        i++;
      } else {
        out.push(' ');
      }
      continue;
    }

    if (inTripleSingle) {
      if (ch === "'" && next === "'" && next2 === "'") {
        inTripleSingle = false;
        out.push(' ', ' ', ' ');
        i += 2;
      } else {
        out.push(' ');
      }
      continue;
    }

    if (inTripleDouble) {
      if (ch === '"' && next === '"' && next2 === '"') {
        inTripleDouble = false;
        out.push(' ', ' ', ' ');
        i += 2;
      } else {
        out.push(' ');
      }
      continue;
    }

    if (inSingle) {
      if (ch === "'" && !isEscaped(code, i)) {
        inSingle = false;
      }
      out.push(' ');
      continue;
    }

    if (inDouble) {
      if (ch === '"' && !isEscaped(code, i)) {
        inDouble = false;
      }
      out.push(' ');
      continue;
    }

    if (inTemplate) {
      if (ch === '`' && !isEscaped(code, i)) {
        inTemplate = false;
      }
      out.push(' ');
      continue;
    }

    // Comment starts
    if (lang === 'python' && ch === '#') {
      inLineComment = true;
      out.push(' ');
      continue;
    }

    if (lang !== 'python' && ch === '/' && next === '/') {
      inLineComment = true;
      out.push(' ', ' ');
      i++;
      continue;
    }

    if (lang !== 'python' && ch === '/' && next === '*') {
      inBlockComment = true;
      out.push(' ', ' ');
      i++;
      continue;
    }

    // Triple quotes in Python
    if (lang === 'python' && ch === "'" && next === "'" && next2 === "'") {
      inTripleSingle = true;
      out.push(' ', ' ', ' ');
      i += 2;
      continue;
    }
    if (lang === 'python' && ch === '"' && next === '"' && next2 === '"') {
      inTripleDouble = true;
      out.push(' ', ' ', ' ');
      i += 2;
      continue;
    }

    if (ch === "'") {
      inSingle = true;
      out.push(' ');
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      out.push(' ');
      continue;
    }
    if (lang === 'javascript' && ch === '`') {
      inTemplate = true;
      out.push(' ');
      continue;
    }

    out.push(ch);
  }

  return out.join('');
};

const isEscaped = (str, index) => {
  let backslashes = 0;
  for (let j = index - 1; j >= 0 && str[j] === '\\'; j--) {
    backslashes++;
  }
  return backslashes % 2 === 1;
};

const escapeRegExp = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const countLeadingSpaces = (line) => {
  let count = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === ' ') count++;
    else if (line[i] === '\t') count += 4;
    else break;
  }
  return count;
};

const HALVING_PATTERN =
  /(\/\/=\s*2|\/=\s*2|\*=\s*2|>>=\s*1|<<=\s*1|\bmid\s*=|\(\s*\w+\s*\+\s*\w+\s*\)\s*(?:\/\/|\/)\s*2|\+\s*\(\s*\w+\s*-\s*\w+\s*\)\s*(?:\/\/|\/)\s*2|\b\w+\s*=\s*\w+\s*(?:\*|\/\/|\/)\s*2\b)/;

const SORT_PATTERNS = {
  python: [/\.sort\s*\(/, /\bsorted\s*\(/],
  javascript: [/\.sort\s*\(/],
  java: [/\bArrays\.sort\s*\(/, /\bCollections\.sort\s*\(/, /\.sorted\s*\(/],
  c: [/\bqsort\s*\(/],
  cpp: [/\bstd::sort\s*\(/, /\bsort\s*\(/, /\bstable_sort\s*\(/]
};

const LINEAR_ALLOC_PATTERNS = {
  python: [
    /\.append\s*\(/,
    /\.extend\s*\(/,
    /\.add\s*\(/,
    /\[[^\]]*\bfor\b[^\]]*\]/,
    /\{[^}]*\bfor\b[^}]*\}/,
    /\b(?:dict|set|defaultdict|Counter)\s*\(/,
    /=\s*\{\s*\}/,
    /\[[^\]]+\]\s*\*\s*[A-Za-z_]\w*/
  ],
  javascript: [
    /\.push\s*\(/,
    /\bnew\s+Array\s*\(/,
    /\bnew\s+Map\b/,
    /\bnew\s+Set\b/,
    /=\s*\{\s*\}/,
    /\.map\s*\(/,
    /\.filter\s*\(/,
    /\.slice\s*\(/,
    /\bArray\.from\s*\(/
  ],
  java: [
    /\bnew\s+(?:ArrayList|LinkedList|HashMap|HashSet|TreeMap|TreeSet|PriorityQueue|Stack|ArrayDeque)\b/,
    /\bnew\s+(?:int|long|double|float|boolean|char|byte|String|Integer)\s*\[[^\]]+\]/
  ],
  c: [
    /\b(?:malloc|calloc|realloc)\s*\(/,
    /\b(?:int|long|double|float|char|size_t)\s+[A-Za-z_]\w*\s*\[\s*[A-Za-z_]\w*\s*\]/
  ],
  cpp: [
    /\b(?:std::)?(?:vector|unordered_map|map|unordered_set|set|queue|stack|deque|priority_queue)\s*</,
    /\.push_back\s*\(/,
    /\.emplace_back\s*\(/,
    /\bnew\s+[A-Za-z_]\w*\s*\[/
  ]
};

const MATRIX_ALLOC_PATTERNS = [
  /vector\s*<\s*(?:std::)?vector\s*</,
  /\bnew\s+\w+\s*\[[^\]]+\]\s*\[[^\]]+\]/,
  /\[[^\]]*\[[^\]]*\bfor\b[^\]]*\][^\]]*\bfor\b[^\]]*\]/
];

const HASH_CONTAINER_PATTERNS = {
  python: [/\bdict\s*\(/, /\bset\s*\(/, /\bdefaultdict\b/, /\bCounter\b/, /=\s*\{\s*\}/, /\{[^}:]+:[^}]*\}/],
  javascript: [/\bnew\s+Map\b/, /\bnew\s+Set\b/],
  java: [/\bHashMap\b/, /\bHashSet\b/],
  c: [],
  cpp: [/\bunordered_map\b/, /\bunordered_set\b/]
};

const SORTED_TREE_CONTAINER_PATTERNS = {
  python: [],
  javascript: [],
  java: [/\bTreeMap\b/, /\bTreeSet\b/],
  c: [],
  cpp: [/\b(?:std::)?map\s*</, /\b(?:std::)?set\s*</]
};

/**
 * Analyzes Python loop nesting depth using indentation and comprehensions.
 */
const analyzePythonLoops = (cleanCode) => {
  const lines = cleanCode.split('\n');
  const blockStack = []; // { indent, isLoop, isHalving }
  let maxLoopDepth = 0;
  let maxEffectiveDepth = 0;
  let hasHalvingLoop = false;
  let halvingLoopCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) continue;

    const indent = countLeadingSpaces(line);
    while (blockStack.length > 0 && blockStack[blockStack.length - 1].indent >= indent) {
      blockStack.pop();
    }

    const activeLoops = blockStack.filter((b) => b.isLoop);
    const activeNonHalving = activeLoops.filter((b) => !b.isHalving).length;

    // Inline comprehensions add loop depth at this line
    const compMatches = trimmed.match(/\bfor\b\s+[A-Za-z_][\w,\s]*\bin\b/g);
    const isLoopHeader = /^(?:async\s+)?(?:for|while)\b/.test(trimmed);

    if (isLoopHeader) {
      // Inspect header + first few body lines for halving/doubling
      let snippet = trimmed;
      for (let j = i + 1; j < Math.min(i + 15, lines.length); j++) {
        const bodyLine = lines[j];
        if (!bodyLine.trim()) continue;
        if (countLeadingSpaces(bodyLine) <= indent) break;
        snippet += '\n' + bodyLine;
      }

      const isHalving = /^while\b/.test(trimmed) && HALVING_PATTERN.test(snippet);
      if (isHalving) {
        hasHalvingLoop = true;
        halvingLoopCount++;
      }

      blockStack.push({ indent, isLoop: true, isHalving });
      const totalDepth = activeLoops.length + 1;
      const effDepth = activeNonHalving + (isHalving ? 0 : 1);
      if (totalDepth > maxLoopDepth) maxLoopDepth = totalDepth;
      if (effDepth > maxEffectiveDepth) maxEffectiveDepth = effDepth;
    } else {
      if (compMatches && compMatches.length > 0) {
        const totalDepth = activeLoops.length + compMatches.length;
        const effDepth = activeNonHalving + compMatches.length;
        if (totalDepth > maxLoopDepth) maxLoopDepth = totalDepth;
        if (effDepth > maxEffectiveDepth) maxEffectiveDepth = effDepth;
      }
      if (/^(?:def|class|if|elif|else|try|except|finally|with)\b/.test(trimmed)) {
        blockStack.push({ indent, isLoop: false, isHalving: false });
      }
    }
  }

  return {
    maxLoopDepth,
    maxNonHalvingLoopDepth: maxEffectiveDepth,
    hasHalvingLoop,
    halvingLoopCount
  };
};

const hasStatementAfterHeaderParen = (trimmed) => {
  const startIdx = trimmed.indexOf('(');
  if (startIdx === -1) return false;
  let parenDepth = 0;
  for (let i = startIdx; i < trimmed.length; i++) {
    if (trimmed[i] === '(') parenDepth++;
    else if (trimmed[i] === ')') {
      parenDepth--;
      if (parenDepth === 0) {
        const rest = trimmed.slice(i + 1).trim();
        return rest.length > 0 && !rest.startsWith('{');
      }
    }
  }
  return false;
};

/**
 * Analyzes brace-scoped loop nesting (JS, Java, C, C++), including JS/Java stream iterators.
 */
const analyzeBraceLoops = (cleanCode, language) => {
  const lines = cleanCode.split('\n');
  let braceDepth = 0;
  const activeLoops = []; // { braceDepth, isHalving, singleLineOnly }
  let pendingLoop = null; // { isHalving }
  let maxLoopDepth = 0;
  let maxEffectiveDepth = 0;
  let hasHalvingLoop = false;
  let halvingLoopCount = 0;

  const iteratorMethodRegex =
    language === 'javascript'
      ? /\.(?:forEach|map|filter|reduce|some|every|find|flatMap)\s*\(/g
      : language === 'java'
      ? /\.(?:forEach|map|filter|flatMap)\s*\(/g
      : null;

  const recordDepth = (totalDepth, nonHalving) => {
    if (totalDepth > maxLoopDepth) maxLoopDepth = totalDepth;
    if (nonHalving > maxEffectiveDepth) maxEffectiveDepth = nonHalving;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Pop any single-statement loops from previous line
    for (let k = activeLoops.length - 1; k >= 0; k--) {
      if (activeLoops[k].singleLineOnly) {
        activeLoops.splice(k, 1);
      }
    }

    const loopHeaderMatch = trimmed.match(/^(?:\}\s*)?(?:for|while|do)\b/);
    let currentLineStartsLoop = false;
    if (loopHeaderMatch && !/^\}\s*while\b/.test(trimmed)) {
      currentLineStartsLoop = true;
      let snippet = trimmed;
      let lookBrace = 0;
      for (let j = i; j < Math.min(i + 15, lines.length); j++) {
        snippet += '\n' + lines[j];
        for (const ch of lines[j]) {
          if (ch === '{') lookBrace++;
          else if (ch === '}') lookBrace--;
        }
        if (j > i && lookBrace <= 0) break;
      }

      const isHalving = HALVING_PATTERN.test(snippet);
      if (isHalving) {
        hasHalvingLoop = true;
        halvingLoopCount++;
      }

      if (pendingLoop) {
        activeLoops.push({
          braceDepth: braceDepth + 1,
          isHalving: pendingLoop.isHalving,
          singleLineOnly: true
        });
      }
      pendingLoop = { isHalving };
    }

    // Check inline higher-order iterators (e.g. arr.map(...) or stream().forEach(...))
    let inlineIterCount = 0;
    if (iteratorMethodRegex) {
      const matches = trimmed.match(iteratorMethodRegex);
      if (matches) inlineIterCount = matches.length;
    }

    // Track peak depth before closing braces on the same line (handles `for (...) { stmt; }`)
    let peakLineLoops = activeLoops.length;
    let peakLineNonHalving = activeLoops.filter((l) => !l.isHalving).length;
    let openedBraceThisLine = false;

    for (let idx = 0; idx < line.length; idx++) {
      const ch = line[idx];
      if (ch === '{') {
        braceDepth++;
        openedBraceThisLine = true;
        if (pendingLoop) {
          activeLoops.push({
            braceDepth,
            isHalving: pendingLoop.isHalving,
            singleLineOnly: false
          });
          pendingLoop = null;
          peakLineLoops = Math.max(peakLineLoops, activeLoops.length);
          peakLineNonHalving = Math.max(
            peakLineNonHalving,
            activeLoops.filter((l) => !l.isHalving).length
          );
        }
      } else if (ch === '}') {
        while (activeLoops.length > 0 && activeLoops[activeLoops.length - 1].braceDepth >= braceDepth) {
          activeLoops.pop();
        }
        braceDepth = Math.max(0, braceDepth - 1);
      }
    }

    // Handle single-statement brace-less loops on the same line or the following line
    if (pendingLoop && !openedBraceThisLine) {
      if (currentLineStartsLoop && hasStatementAfterHeaderParen(trimmed)) {
        activeLoops.push({
          braceDepth: braceDepth + 1,
          isHalving: pendingLoop.isHalving,
          singleLineOnly: true
        });
        pendingLoop = null;
        peakLineLoops = Math.max(peakLineLoops, activeLoops.length);
        peakLineNonHalving = Math.max(
          peakLineNonHalving,
          activeLoops.filter((l) => !l.isHalving).length
        );
      } else if (!currentLineStartsLoop) {
        activeLoops.push({
          braceDepth: braceDepth + 1,
          isHalving: pendingLoop.isHalving,
          singleLineOnly: true
        });
        pendingLoop = null;
        peakLineLoops = Math.max(peakLineLoops, activeLoops.length);
        peakLineNonHalving = Math.max(
          peakLineNonHalving,
          activeLoops.filter((l) => !l.isHalving).length
        );
      }
    }

    recordDepth(peakLineLoops + inlineIterCount, peakLineNonHalving + inlineIterCount);
  }

  return {
    maxLoopDepth,
    maxNonHalvingLoopDepth: maxEffectiveDepth,
    hasHalvingLoop,
    halvingLoopCount
  };
};

/**
 * Detects declared functions and checks for recursive self-calls.
 */
const analyzeRecursion = (cleanCode, language) => {
  const lines = cleanCode.split('\n');
  const functions = [];

  if (language === 'python') {
    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].match(/^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(/);
      if (!match) continue;
      const fnName = match[1];
      const baseIndent = countLeadingSpaces(lines[i]);
      const bodyLines = [];
      for (let j = i + 1; j < lines.length; j++) {
        if (!lines[j].trim()) continue;
        if (countLeadingSpaces(lines[j]) <= baseIndent) break;
        bodyLines.push(lines[j]);
      }
      functions.push({ name: fnName, body: bodyLines.join('\n') });
    }
  } else {
    // JS, Java, C, C++
    const regexes =
      language === 'javascript'
        ? [
            /^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/,
            /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/
          ]
        : [
            /^\s*(?:(?:public|private|protected|static|final|inline|virtual|const|unsigned|signed|struct|template\s*<[^>]*>)\s+)*[A-Za-z_][\w:<>,\s*&[\]]*\s+([A-Za-z_]\w*)\s*\([^;]*\)\s*(?:\{|throws\b|$)/
          ];

    for (let i = 0; i < lines.length; i++) {
      let fnName = null;
      for (const rx of regexes) {
        const m = lines[i].match(rx);
        if (m && m[1] && !CONTROL_KEYWORDS.has(m[1])) {
          fnName = m[1];
          break;
        }
      }
      if (!fnName) continue;

      // Collect body until matching brace closes
      let depth = 0;
      let started = false;
      const bodyLines = [];
      for (let j = i; j < lines.length; j++) {
        const text =
          j === i
            ? lines[j].replace(new RegExp(`(?<![A-Za-z0-9_$])${escapeRegExp(fnName)}(?=\\s*\\()`), '')
            : lines[j];
        bodyLines.push(text);
        for (const ch of lines[j]) {
          if (ch === '{') {
            depth++;
            started = true;
          } else if (ch === '}') {
            depth--;
          }
        }
        if (started && depth <= 0) break;
        if (!started && j > i + 2) break;
      }

      if (started) {
        functions.push({ name: fnName, body: bodyLines.join('\n') });
      }
    }
  }

  let hasRecursion = false;
  let recursionBranching = 0;
  let recursionIsHalving = false;

  const hasMemoization =
    /@(?:lru_)?cache\b|\bmemo\b|\bdp\s*\[|\bcache\s*\[/.test(cleanCode);

  for (const fn of functions) {
    const callRegex = new RegExp(`(?<![A-Za-z0-9_$])${escapeRegExp(fn.name)}\\s*\\(`, 'g');
    const matches = fn.body.match(callRegex);
    const selfCalls = matches ? matches.length : 0;
    if (selfCalls >= 1) {
      hasRecursion = true;
      if (selfCalls > recursionBranching) recursionBranching = selfCalls;
      if (HALVING_PATTERN.test(fn.body) || /\bmid\b/.test(fn.body)) {
        recursionIsHalving = true;
      }
    }
  }

  return {
    hasRecursion,
    recursionBranching,
    recursionIsHalving,
    hasMemoization
  };
};

/**
 * Estimates Big-O time and space complexity and collects structural signals for a single snippet.
 */
export const analyzeCodeComplexity = (code, language) => {
  const lang = (language || '').toLowerCase();
  const cleanCode = stripCommentsAndStrings(code || '', lang);

  const loopInfo =
    lang === 'python' ? analyzePythonLoops(cleanCode) : analyzeBraceLoops(cleanCode, lang);

  const recursionInfo = analyzeRecursion(cleanCode, lang);

  const sortPatterns = SORT_PATTERNS[lang] || [];
  const hasSort = sortPatterns.some((rx) => rx.test(cleanCode));

  const allocPatterns = LINEAR_ALLOC_PATTERNS[lang] || [];
  const hasLinearAllocation = allocPatterns.some((rx) => rx.test(cleanCode));
  const has2DAllocation = MATRIX_ALLOC_PATTERNS.some((rx) => rx.test(cleanCode));

  const usesHashContainer = (HASH_CONTAINER_PATTERNS[lang] || []).some((rx) => rx.test(cleanCode));
  const usesSortedTreeContainer = (SORTED_TREE_CONTAINER_PATTERNS[lang] || []).some((rx) =>
    rx.test(cleanCode)
  );

  // Estimate Time Complexity
  let time = 'O(1)';
  if (
    recursionInfo.hasRecursion &&
    recursionInfo.recursionBranching >= 2 &&
    !recursionInfo.hasMemoization
  ) {
    time = recursionInfo.recursionIsHalving ? 'O(n log n)' : 'O(2^n)';
  } else if (loopInfo.maxLoopDepth === 0) {
    if (hasSort) {
      time = 'O(n log n)';
    } else if (recursionInfo.hasRecursion) {
      time = recursionInfo.recursionIsHalving ? 'O(log n)' : 'O(n)';
    }
  } else {
    const polyDepth = loopInfo.maxNonHalvingLoopDepth;
    if (polyDepth === 0) {
      time = hasSort ? 'O(n log n)' : 'O(log n)';
    } else if (polyDepth === 1) {
      time = loopInfo.hasHalvingLoop || hasSort ? 'O(n log n)' : 'O(n)';
    } else if (polyDepth === 2) {
      time = 'O(n^2)';
    } else {
      time = `O(n^${polyDepth})`;
    }
  }

  // Estimate Space Complexity
  let space = 'O(1)';
  if (has2DAllocation) {
    space = 'O(n^2)';
  } else if (hasLinearAllocation) {
    space = 'O(n)';
  } else if (recursionInfo.hasRecursion) {
    space = recursionInfo.recursionIsHalving ? 'O(log n)' : 'O(n)';
  }

  // Detect inner-loop complexity pitfalls in this snippet
  const pitfalls = [];
  if (loopInfo.maxLoopDepth >= 1) {
    if (/(\.includes\s*\(|\.indexOf\s*\(|\bstd::find\s*\()/.test(cleanCode)) {
      pitfalls.push('Linear lookup (.includes / .indexOf / std::find) detected alongside loop constructs.');
    }
    if (
      lang === 'cpp' &&
      /\([^)]*\b(?:std::)?(?:vector|string|unordered_map|map)(?:\s*<[^>]*>)?\s+[A-Za-z_]\w*\s*[,)]/.test(cleanCode)
    ) {
      pitfalls.push('C++ container parameter may be passed by value instead of const reference (&).');
    }
    if (
      lang === 'java' &&
      /\bString\s+[A-Za-z_]\w*\s*=/.test(cleanCode) &&
      /\b[A-Za-z_]\w*\s*\+=\s*/.test(cleanCode)
    ) {
      pitfalls.push('Java String concatenation (+=) detected with loop constructs; consider StringBuilder.');
    }
  }

  return {
    time,
    space,
    maxLoopDepth: loopInfo.maxLoopDepth,
    maxNonHalvingLoopDepth: loopInfo.maxNonHalvingLoopDepth,
    hasHalvingLoop: loopInfo.hasHalvingLoop,
    hasRecursion: recursionInfo.hasRecursion,
    recursionBranching: recursionInfo.recursionBranching,
    hasSort,
    hasLinearAllocation,
    has2DAllocation,
    usesHashContainer,
    usesSortedTreeContainer,
    pitfalls
  };
};

const normalizeBigO = (val) =>
  String(val || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');

/**
 * Compares static complexity & structural parity between sourceCode and targetCode,
 * cross-checked with optional AI-reported complexity estimates.
 */
export const verifyComplexityParity = ({
  sourceCode,
  sourceLanguage,
  targetCode,
  targetLanguage,
  aiComplexity = null
}) => {
  const source = analyzeCodeComplexity(sourceCode, sourceLanguage);
  const target = analyzeCodeComplexity(targetCode, targetLanguage);

  const timeMatch = source.time === target.time;
  const spaceMatch = source.space === target.space;
  const loopDepthMatch = source.maxLoopDepth === target.maxLoopDepth;
  const recursionMatch =
    source.hasRecursion === target.hasRecursion &&
    (source.recursionBranching >= 2) === (target.recursionBranching >= 2);
  const structuralMatch = loopDepthMatch && recursionMatch;

  const warnings = [];
  if (!timeMatch) {
    warnings.push(
      `Time complexity may have shifted from ${source.time} (${sourceLanguage}) to ${target.time} (${targetLanguage}).`
    );
  }
  if (!spaceMatch) {
    warnings.push(
      `Space complexity may have shifted from ${source.space} (${sourceLanguage}) to ${target.space} (${targetLanguage}).`
    );
  }
  if (!loopDepthMatch) {
    warnings.push(
      `Loop nesting depth changed from ${source.maxLoopDepth} in ${sourceLanguage} to ${target.maxLoopDepth} in ${targetLanguage}.`
    );
  }
  if (!recursionMatch) {
    warnings.push(
      `Recursion pattern differs between ${sourceLanguage} and ${targetLanguage}.`
    );
  }
  if (source.usesHashContainer && target.usesSortedTreeContainer && !target.usesHashContainer) {
    warnings.push(
      `Hash container (${sourceLanguage}) appears mapped to a sorted tree container in ${targetLanguage}, which changes O(1) lookup to O(log n).`
    );
  }
  for (const pitfall of target.pitfalls) {
    warnings.push(pitfall);
  }

  // Check if AI's reported complexity disagrees with static scan
  const aiSourceTime = aiComplexity?.sourceTime || '';
  const aiTargetTime = aiComplexity?.targetTime || '';
  const aiSourceSpace = aiComplexity?.sourceSpace || '';
  const aiTargetSpace = aiComplexity?.targetSpace || '';

  const checks = [
    {
      id: 'time',
      label: 'Time Complexity Parity',
      passed: timeMatch,
      detail: `${source.time} -> ${target.time}`
    },
    {
      id: 'space',
      label: 'Space Complexity Parity',
      passed: spaceMatch,
      detail: `${source.space} -> ${target.space}`
    },
    {
      id: 'loops',
      label: 'Loop Nesting Depth',
      passed: loopDepthMatch,
      detail: `Source: ${source.maxLoopDepth}, Target: ${target.maxLoopDepth}`
    },
    {
      id: 'recursion',
      label: 'Recursion Pattern',
      passed: recursionMatch,
      detail:
        source.hasRecursion || target.hasRecursion
          ? `Source: ${source.hasRecursion ? 'Yes' : 'No'}, Target: ${target.hasRecursion ? 'Yes' : 'No'}`
          : 'Iterative (No recursion)'
    },
    {
      id: 'pitfalls',
      label: 'Data Structure & Loop Guards',
      passed:
        target.pitfalls.length === 0 &&
        !(source.usesHashContainer && target.usesSortedTreeContainer && !target.usesHashContainer),
      detail:
        target.pitfalls.length === 0 &&
        !(source.usesHashContainer && target.usesSortedTreeContainer && !target.usesHashContainer)
          ? 'No complexity regression patterns detected'
          : 'Potential target complexity overhead flagged'
    }
  ];

  let status = 'verified';
  if (!timeMatch || !spaceMatch) {
    status = 'mismatch';
  } else if (warnings.length > 0) {
    status = 'warning';
  }

  const aiMatchesTime =
    !aiSourceTime || !aiTargetTime || normalizeBigO(aiSourceTime) === normalizeBigO(aiTargetTime);
  const aiMatchesSpace =
    !aiSourceSpace || !aiTargetSpace || normalizeBigO(aiSourceSpace) === normalizeBigO(aiTargetSpace);

  const summary =
    status === 'verified'
      ? `Static structural check verified matching complexity: Time ${target.time}, Space ${target.space}.`
      : `Static structural check flagged ${warnings.length} complexity notice${warnings.length === 1 ? '' : 's'} (${source.time}/${source.space} vs ${target.time}/${target.space}).`;

  return {
    status,
    timeMatch,
    spaceMatch,
    structuralMatch,
    aiComplexityMatch: aiMatchesTime && aiMatchesSpace,
    aiAudited: false,
    source: {
      time: source.time,
      space: source.space,
      maxLoopDepth: source.maxLoopDepth,
      hasRecursion: source.hasRecursion,
      recursionBranching: source.recursionBranching,
      hasSort: source.hasSort,
      hasHalvingLoop: source.hasHalvingLoop,
      hasLinearAllocation: source.hasLinearAllocation,
      has2DAllocation: source.has2DAllocation,
      aiTime: aiSourceTime,
      aiSpace: aiSourceSpace
    },
    target: {
      time: target.time,
      space: target.space,
      maxLoopDepth: target.maxLoopDepth,
      hasRecursion: target.hasRecursion,
      recursionBranching: target.recursionBranching,
      hasSort: target.hasSort,
      hasHalvingLoop: target.hasHalvingLoop,
      hasLinearAllocation: target.hasLinearAllocation,
      has2DAllocation: target.has2DAllocation,
      aiTime: aiTargetTime,
      aiSpace: aiTargetSpace
    },
    explanation: aiComplexity?.explanation || '',
    checks,
    warnings,
    summary
  };
};

const NON_TRIVIAL_CODE_PATTERN =
  /\b(?:def|function|class|struct)\b|\[[^\]]*:[^\]]*\]|\.(?:pop|shift|unshift|slice|splice|erase|insert|find|indexOf|includes|contains)\s*\(/;

/**
 * Determines whether an independent AI complexity audit pass adds value
 * (skips trivial single-expression O(1) snippets without functions, loops, or containers).
 */
export const shouldRunAiComplexityAudit = ({
  sourceCode = '',
  sourceLanguage = '',
  targetCode = '',
  targetLanguage = '',
  staticAnalysis = null
}) => {
  if (staticAnalysis && staticAnalysis.status !== 'verified') {
    return true;
  }

  const s = staticAnalysis?.source;
  const t = staticAnalysis?.target;
  if (
    s?.maxLoopDepth > 0 ||
    t?.maxLoopDepth > 0 ||
    s?.hasRecursion ||
    t?.hasRecursion ||
    s?.hasSort ||
    t?.hasSort ||
    s?.hasLinearAllocation ||
    t?.hasLinearAllocation ||
    s?.has2DAllocation ||
    t?.has2DAllocation
  ) {
    return true;
  }

  const cleanSource = stripCommentsAndStrings(sourceCode, sourceLanguage);
  const cleanTarget = stripCommentsAndStrings(targetCode, targetLanguage);
  return NON_TRIVIAL_CODE_PATTERN.test(cleanSource) || NON_TRIVIAL_CODE_PATTERN.test(cleanTarget);
};

/**
 * Builds complexity analysis directly from the conversion AI's reported complexity block
 * when the separate AI audit pass is skipped or unavailable.
 */
export const buildComplexityFromAiEstimate = ({ staticAnalysis, aiComplexity }) => {
  if (
    !aiComplexity ||
    (!aiComplexity.sourceTime && !aiComplexity.targetTime && !aiComplexity.sourceSpace && !aiComplexity.targetSpace)
  ) {
    return staticAnalysis;
  }

  const sourceTime = aiComplexity.sourceTime || staticAnalysis.source.time;
  const targetTime = aiComplexity.targetTime || staticAnalysis.target.time;
  const sourceSpace = aiComplexity.sourceSpace || staticAnalysis.source.space;
  const targetSpace = aiComplexity.targetSpace || staticAnalysis.target.space;

  const timeMatch = normalizeBigO(sourceTime) === normalizeBigO(targetTime);
  const spaceMatch = normalizeBigO(sourceSpace) === normalizeBigO(targetSpace);

  const warnings = [];
  if (!timeMatch) {
    warnings.push(`Time complexity shifted from ${sourceTime} to ${targetTime}.`);
  }
  if (!spaceMatch) {
    warnings.push(`Space complexity shifted from ${sourceSpace} to ${targetSpace}.`);
  }

  const status = !timeMatch || !spaceMatch ? 'mismatch' : 'verified';
  const summary =
    status === 'verified'
      ? `Verified matching complexity: Time ${targetTime}, Space ${targetSpace}.`
      : `Complexity check flagged ${warnings.length} issue${warnings.length === 1 ? '' : 's'} (${sourceTime}/${sourceSpace} vs ${targetTime}/${targetSpace}).`;

  const checks = [
    {
      id: 'time',
      label: 'Time Complexity Parity',
      passed: timeMatch,
      detail: `${sourceTime} -> ${targetTime}`
    },
    {
      id: 'space',
      label: 'Space Complexity Parity',
      passed: spaceMatch,
      detail: `${sourceSpace} -> ${targetSpace}`
    },
    ...(staticAnalysis.checks || []).filter((c) => c.id === 'loops' || c.id === 'recursion')
  ];

  return {
    ...staticAnalysis,
    status,
    timeMatch,
    spaceMatch,
    aiComplexityMatch: timeMatch && spaceMatch,
    aiAudited: false,
    source: {
      ...staticAnalysis.source,
      time: sourceTime,
      space: sourceSpace,
      aiTime: sourceTime,
      aiSpace: sourceSpace
    },
    target: {
      ...staticAnalysis.target,
      time: targetTime,
      space: targetSpace,
      aiTime: targetTime,
      aiSpace: targetSpace
    },
    explanation: aiComplexity.explanation || staticAnalysis.explanation,
    checks,
    warnings,
    summary
  };
};

/**
 * Merges the AI Complexity Auditor findings as the authoritative complexity calculation.
 */
export const mergeAiAuditIntoComplexityAnalysis = ({ staticAnalysis, aiAudit }) => {
  if (!aiAudit) {
    return staticAnalysis;
  }

  const sourceTime = aiAudit.sourceTime || staticAnalysis.source.time;
  const targetTime = aiAudit.targetTime || staticAnalysis.target.time;
  const sourceSpace = aiAudit.sourceSpace || staticAnalysis.source.space;
  const targetSpace = aiAudit.targetSpace || staticAnalysis.target.space;

  const timeMatch = aiAudit.preservesTime;
  const spaceMatch = aiAudit.preservesSpace;
  const aiAuditPassed = timeMatch && spaceMatch;

  const warningSet = new Set(aiAudit.issues || []);
  if (!timeMatch && warningSet.size === 0) {
    warningSet.add(`Time complexity shifted from ${sourceTime} to ${targetTime}.`);
  }
  if (!spaceMatch && (!aiAudit.issues || aiAudit.issues.length === 0)) {
    warningSet.add(`Space complexity shifted from ${sourceSpace} to ${targetSpace}.`);
  }

  const warnings = Array.from(warningSet);
  const checks = [
    {
      id: 'time',
      label: 'Time Complexity Parity',
      passed: timeMatch,
      detail: `${sourceTime} -> ${targetTime}`
    },
    {
      id: 'space',
      label: 'Space Complexity Parity',
      passed: spaceMatch,
      detail: `${sourceSpace} -> ${targetSpace}`
    },
    ...(staticAnalysis.checks || []).filter((c) => c.id === 'loops' || c.id === 'recursion'),
    {
      id: 'guards',
      label: 'Algorithmic Parity Check',
      passed: aiAuditPassed && warnings.length === 0,
      detail:
        aiAuditPassed && warnings.length === 0
          ? `Time ${targetTime}, Space ${targetSpace}`
          : `${warnings.length} regression${warnings.length === 1 ? '' : 's'} detected`
    }
  ];

  let status = 'verified';
  if (!timeMatch || !spaceMatch) {
    status = 'mismatch';
  } else if (warnings.length > 0) {
    status = 'warning';
  }

  const summary =
    status === 'verified'
      ? `Verified matching complexity: Time ${targetTime}, Space ${targetSpace}.`
      : `Complexity check flagged ${warnings.length} issue${warnings.length === 1 ? '' : 's'} (${sourceTime}/${sourceSpace} vs ${targetTime}/${targetSpace}).`;

  return {
    ...staticAnalysis,
    status,
    timeMatch,
    spaceMatch,
    aiComplexityMatch: aiAuditPassed,
    aiAudited: true,
    source: {
      ...staticAnalysis.source,
      time: sourceTime,
      space: sourceSpace,
      aiTime: sourceTime,
      aiSpace: sourceSpace
    },
    target: {
      ...staticAnalysis.target,
      time: targetTime,
      space: targetSpace,
      aiTime: targetTime,
      aiSpace: targetSpace
    },
    explanation: aiAudit.explanation || staticAnalysis.explanation,
    checks,
    warnings,
    summary
  };
};

export const scoreComplexityAnalysis = (analysis) => {
  if (!analysis) return 0;
  return (
    (analysis.status === 'verified' ? 10 : 0) +
    (analysis.timeMatch ? 4 : 0) +
    (analysis.spaceMatch ? 4 : 0) +
    (analysis.structuralMatch ? 2 : 0) +
    (analysis.aiAudited && analysis.aiComplexityMatch ? 2 : 0) -
    (analysis.warnings?.length || 0) * 0.25
  );
};
