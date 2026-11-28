import React from 'react';

const CODE_START_PATTERNS = [
  /^\s*(public\s+|private\s+|protected\s+)?(abstract\s+|final\s+|static\s+)?(class|interface|enum|struct)\s+/,
  /^\s*#(include|define|pragma)/,
  /^\s*using\s+namespace\s+/,
  /^\s*import\s+[\w.]+;/,
  /^\s*package\s+[\w.]+;/,
  /^\s*(public|private|protected|static|virtual|void|int|long|float|double|boolean|bool|char|String)\s+/,
  /^\s*\/\//,
  /^\s*\{/,
];

function isLikelyCodeLine(line) {
  return CODE_START_PATTERNS.some((re) => re.test(line));
}

/**
 * Strip string literals and line comments so braces inside strings/comments
 * don't affect indentation depth calculation.
 */
function stripStringsAndComments(line) {
  return line
    .replace(/\/\/.*$/, '')
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/'(?:\\.|[^'\\])*'/g, "''");
}

/**
 * Cleanly indents C++ / Java / C# code extracted from Word.
 * If the snippet already has meaningful leading whitespace, preserves it;
 * otherwise applies standard 4-space indentation based on { } blocks,
 * access modifiers (public:/private:/protected:), and switch case/default labels.
 */
function formatCodeIndent(code) {
  const rawLines = code.split('\n');
  const alreadyIndented = rawLines.some((l) => /^(\t| {2,})\S/.test(l));
  if (alreadyIndented) {
    return code;
  }

  let depth = 0;
  const formatted = [];

  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      formatted.push('');
      continue;
    }

    const clean = stripStringsAndComments(trimmed);

    // Count leading closing braces on this line (e.g., "}" or "};" or "} catch")
    const leadingCloseMatch = clean.match(/^(\}+)/);
    const leadingCloses = leadingCloseMatch ? leadingCloseMatch[1].length : 0;

    // Dedent before printing this line if it starts with closing brace(s)
    const lineDepthBefore = Math.max(0, depth - leadingCloses);

    // C++ access specifiers (public:, private:, protected:) or switch case/default
    const isAccessLabel = /^(public|private|protected)\s*:$/.test(trimmed);
    const isCaseLabel = /^(case\b.*:|default\s*:)$/.test(trimmed);
    const visualDepth =
      (isAccessLabel || isCaseLabel) && lineDepthBefore > 0
        ? lineDepthBefore - 1
        : lineDepthBefore;

    formatted.push('    '.repeat(visualDepth) + trimmed);

    // Compute net brace change for subsequent lines
    const opens = (clean.match(/\{/g) || []).length;
    const closes = (clean.match(/\}/g) || []).length;
    depth = Math.max(0, depth + opens - closes);
  }

  return formatted.join('\n');
}

/**
 * Renders question content cleanly, separating Vietnamese question prose
 * from embedded C++/Java/C# code blocks with proper indentation while
 * preserving 100% of original text.
 */
export default function QuestionText({ content, hasCode }) {
  if (!content) return null;

  if (!hasCode || !content.includes('\n')) {
    return <p className="q-prose">{content}</p>;
  }

  const lines = content.split('\n');
  let codeStartIdx = -1;
  for (let i = 1; i < lines.length; i++) {
    if (isLikelyCodeLine(lines[i])) {
      codeStartIdx = i;
      break;
    }
  }

  if (codeStartIdx === -1) {
    return <p className="q-prose">{content}</p>;
  }

  const prosePart = lines.slice(0, codeStartIdx).join('\n').trim();
  const codePart = formatCodeIndent(lines.slice(codeStartIdx).join('\n'));

  return (
    <div>
      {prosePart && <p className="q-prose">{prosePart}</p>}
      <pre className="q-code">
        <code>{codePart}</code>
      </pre>
    </div>
  );
}
