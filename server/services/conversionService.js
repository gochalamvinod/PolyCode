import {
  validateConversionRequest,
  validateAiResponseStructure,
  validateTargetSyntax,
  validateComplexityAuditResponse
} from './validatorService.js';
import {
  verifyComplexityParity,
  shouldRunAiComplexityAudit,
  buildComplexityFromAiEstimate,
  mergeAiAuditIntoComplexityAnalysis,
  scoreComplexityAnalysis
} from './complexityService.js';
import {
  buildConversionPrompt,
  buildComplexityRepairPrompt,
  buildComplexityAuditPrompt
} from './promptService.js';
import { requestAiConversion } from './aiService.js';
import { Conversion } from '../models/Conversion.js';

const MAX_COMPLEXITY_REPAIRS = 2;

const evaluateComplexity = async ({
  sourceCode,
  sourceLanguage,
  targetCode,
  targetLanguage,
  aiComplexity,
  settings,
  apiKeys
}) => {
  const staticAnalysis = verifyComplexityParity({
    sourceCode,
    sourceLanguage,
    targetCode,
    targetLanguage,
    aiComplexity
  });

  if (
    settings?.verifyComplexity === false ||
    !shouldRunAiComplexityAudit({
      sourceCode,
      sourceLanguage,
      targetCode,
      targetLanguage,
      staticAnalysis
    })
  ) {
    return buildComplexityFromAiEstimate({ staticAnalysis, aiComplexity });
  }

  try {
    const auditPrompts = buildComplexityAuditPrompt({
      sourceLanguage,
      targetLanguage,
      sourceCode,
      convertedCode: targetCode
    });

    const { result: aiAudit } = await requestAiConversion({
      systemPrompt: auditPrompts.systemPrompt,
      userPrompt: auditPrompts.userPrompt,
      apiKeys,
      validateResponse: validateComplexityAuditResponse
    });

    return mergeAiAuditIntoComplexityAnalysis({ staticAnalysis, aiAudit });
  } catch (auditErr) {
    // Non-fatal: fall back to the conversion AI's complexity block (or static estimate if absent)
    console.warn(`[Complexity AI Audit Skipped] ${auditErr.message}`);
    return buildComplexityFromAiEstimate({ staticAnalysis, aiComplexity });
  }
};

export const processCodeConversion = async ({
  sourceLanguage,
  targetLanguage,
  sourceCode,
  settings = {},
  additionalInstructions = '',
  apiKeys = [],
  userId = null
}) => {
  // Step 1: Validate request input
  validateConversionRequest({ sourceLanguage, targetLanguage, sourceCode });

  // Step 2: Build AI prompts
  const { systemPrompt, userPrompt, sourceName, targetName } = buildConversionPrompt({
    sourceLanguage,
    targetLanguage,
    sourceCode,
    settings,
    additionalInstructions
  });

  // Step 3 & 4: Request conversion from AI provider (with sequential API key fallback) & validate output
  let { result: validatedAiOutput, meta: aiMetadata } = await requestAiConversion({
    systemPrompt,
    userPrompt,
    apiKeys,
    validateResponse: validateAiResponseStructure
  });

  // Step 5: Heuristic target syntax & dual (static + AI) complexity parity verification
  let syntaxCheck = validateTargetSyntax(validatedAiOutput.convertedCode, targetLanguage);
  let complexityAnalysis = await evaluateComplexity({
    sourceCode,
    sourceLanguage,
    targetCode: validatedAiOutput.convertedCode,
    targetLanguage,
    aiComplexity: validatedAiOutput.complexity,
    settings,
    apiKeys
  });

  // Step 5b: Enforce time/space complexity preservation via up to 2 targeted repair passes on drift
  const needsRepair = (analysis) => {
    const hasHashToTreeRegression = analysis.warnings.some((w) =>
      w.includes('sorted tree container')
    );
    return (
      analysis.status === 'mismatch' ||
      (settings?.codePreferences !== 'optimize_safe' && hasHashToTreeRegression)
    );
  };

  let repairAttempts = 0;
  let currentScore = scoreComplexityAnalysis(complexityAnalysis);

  while (needsRepair(complexityAnalysis) && repairAttempts < MAX_COMPLEXITY_REPAIRS) {
    repairAttempts++;
    try {
      const repairPrompts = buildComplexityRepairPrompt({
        sourceLanguage,
        targetLanguage,
        sourceCode,
        previousTargetCode: validatedAiOutput.convertedCode,
        complexityAnalysis,
        settings,
        additionalInstructions
      });

      const repairedResponse = await requestAiConversion({
        systemPrompt: repairPrompts.systemPrompt,
        userPrompt: repairPrompts.userPrompt,
        apiKeys,
        validateResponse: validateAiResponseStructure
      });

      const repairedSyntax = validateTargetSyntax(
        repairedResponse.result.convertedCode,
        targetLanguage
      );
      const repairedComplexity = await evaluateComplexity({
        sourceCode,
        sourceLanguage,
        targetCode: repairedResponse.result.convertedCode,
        targetLanguage,
        aiComplexity: repairedResponse.result.complexity,
        settings,
        apiKeys
      });

      const repairedScore = scoreComplexityAnalysis(repairedComplexity);
      if (repairedScore > currentScore || repairedComplexity.status === 'verified') {
        validatedAiOutput = repairedResponse.result;
        aiMetadata = repairedResponse.meta;
        syntaxCheck = repairedSyntax;
        complexityAnalysis = {
          ...repairedComplexity,
          autoRepaired: true,
          repairAttempts
        };
        currentScore = repairedScore;
      } else {
        break;
      }
    } catch (repairErr) {
      // Non-fatal: retain the best valid conversion and surface any complexity warning
      console.warn(`[Complexity Repair #${repairAttempts} Skipped] ${repairErr.message}`);
      break;
    }
  }

  const combinedWarnings = [
    ...validatedAiOutput.warnings,
    ...syntaxCheck.warnings,
    ...complexityAnalysis.warnings
  ];

  const resultData = {
    sourceLanguage,
    targetLanguage,
    sourceName,
    targetName,
    sourceCode,
    convertedCode: validatedAiOutput.convertedCode,
    summary: validatedAiOutput.summary,
    explanation: validatedAiOutput.explanation,
    warnings: combinedWarnings,
    assumptions: validatedAiOutput.assumptions,
    confidence: validatedAiOutput.confidence,
    conversionStatus: 'completed',
    settings,
    syntaxValid: syntaxCheck.isValid,
    complexityAnalysis,
    aiMetadata
  };

  // Step 6: If user is authenticated, persist into MongoDB
  let savedRecord = null;
  if (userId) {
    try {
      savedRecord = await Conversion.create({
        userId,
        sourceLanguage,
        targetLanguage,
        sourceCode,
        convertedCode: validatedAiOutput.convertedCode,
        summary: validatedAiOutput.summary,
        explanation: validatedAiOutput.explanation,
        warnings: combinedWarnings,
        assumptions: validatedAiOutput.assumptions,
        confidence: validatedAiOutput.confidence,
        conversionStatus: 'completed',
        settings,
        complexityAnalysis
      });
      resultData._id = savedRecord._id;
      resultData.createdAt = savedRecord.createdAt;
    } catch (dbError) {
      console.error('[Database Warning] Failed to save conversion to user history:', dbError.message);
      // Non-fatal: Still return converted code to the user even if DB save fails
    }
  }

  return resultData;
};
