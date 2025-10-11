<!-- fe40c0aa-067a-4cde-a2f5-683bdec790f4 21495f41-66e5-484a-a273-bc99b0aaa066 -->

# Fix GitHub Copilot CLI JSON Parsing

## Problem Analysis

The Copilot CLI wraps JSON output for readability, breaking it across multiple lines:

- Literal newlines appear in string values: `"reasoning": "text\n   more text"`
- Literal newlines break JSON structure: `"confidence":\n   0.95`

Current `extractJsonFromOutput()` doesn't handle this wrapping, causing all parsing attempts to fail.

## Solution

### 1. Update JSON Extraction Logic (`src/services/copilot/cli.ts`)

Add preprocessing step in `extractJsonFromOutput()` after removing bullet points:

- Detect and collapse CLI text-wrapping (newline + indentation spaces → single space)
- Try parsing the unwrapped version before attempting other methods
- Preserve existing fallback methods for other output formats

Key change at line 243:

```typescript
// After bullet removal and trimming, add:
const unwrappedOutput = cleanedOutput.replace(/\n\s+/g, ' ');
// Try parsing unwrappedOutput first
```

### 2. Create Unit Test

Create `src/services/copilot/cli.test.ts`:

- Use actual failing output from logs (lines 40, 44, 48)
- Test `extractJsonFromOutput()` with real CLI output
- Verify it extracts valid JSON with correct structure
- Test edge cases (code blocks, direct JSON, etc.)

### 3. Run Test and Iterate

Execute test to validate fix works with real-world output.

## Files to Modify

- `src/services/copilot/cli.ts` - Add unwrapping logic to `extractJsonFromOutput()`
- `src/services/copilot/cli.test.ts` - New test file with real output samples

### To-dos

- [ ] Add text-unwrapping preprocessing to extractJsonFromOutput() function
- [ ] Create unit test file with actual CLI output from logs
- [ ] Run test to verify fix handles real CLI output correctly
