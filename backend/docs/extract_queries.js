const fs = require('fs');
const path = require('path');

function getFiles(dir, exts) {
  let res = [];
  if (!fs.existsSync(dir)) return res;
  for (const f of fs.readdirSync(dir)) {
    const full = path.join(dir, f);
    if (fs.statSync(full).isDirectory()) {
      res = res.concat(getFiles(full, exts));
    } else if (exts.some(e => f.endsWith(e))) {
      res.push(full);
    }
  }
  return res;
}

const allFiles = [
  ...getFiles('payroll-backend/src', ['.js']),
  ...getFiles('payroll-backend/ml', ['.py']),
  ...getFiles('payroll-backend/scripts', ['.js'])
];

function extractStringLiterals(code, isPython) {
  const strings = [];
  let i = 0;
  const len = code.length;

  while (i < len) {
    if (isPython && code[i] === '#') {
      while (i < len && code[i] !== '\n') i++;
      continue;
    }
    if (!isPython && code[i] === '/' && code[i + 1] === '/') {
      while (i < len && code[i] !== '\n') i++;
      continue;
    }
    if (!isPython && code[i] === '/' && code[i + 1] === '*') {
      i += 2;
      while (i < len && !(code[i - 1] === '*' && code[i] === '/')) i++;
      continue;
    }

    if (isPython && (code.slice(i, i + 3) === '"""' || code.slice(i, i + 3) === "'''")) {
      const q = code.slice(i, i + 3);
      const startIdx = i;
      i += 3;
      while (i < len && code.slice(i, i + 3) !== q) {
        if (code[i] === '\\') i += 2;
        else i++;
      }
      i += 3;
      const raw = code.slice(startIdx, i);
      const inner = raw.slice(3, -3);
      strings.push({ index: startIdx, text: inner, raw });
      continue;
    }

    if (!isPython && code[i] === '`') {
      const startIdx = i;
      i++;
      while (i < len && code[i] !== '`') {
        if (code[i] === '\\') i += 2;
        else i++;
      }
      i++;
      const raw = code.slice(startIdx, i);
      const inner = raw.slice(1, -1);
      strings.push({ index: startIdx, text: inner, raw });
      continue;
    }

    if (code[i] === '"' || code[i] === "'") {
      const q = code[i];
      const startIdx = i;
      i++;
      while (i < len && code[i] !== q) {
        if (code[i] === '\\') i += 2;
        else if (code[i] === '\n' && !isPython) break;
        else i++;
      }
      if (code[i] === q) i++;
      const raw = code.slice(startIdx, i);
      const inner = raw.slice(1, raw.endsWith(q) ? -1 : undefined);
      strings.push({ index: startIdx, text: inner, raw });
      continue;
    }

    i++;
  }
  return strings;
}

function findNearestFunction(lines, lineIdx) {
  for (let j = lineIdx; j >= 0; j--) {
    const line = lines[j];
    // Check const/let name = async or const/let name = (
    const mArrow = line.match(/(?:const|let|var)\s+([a-zA-Z0-9_]+)\s*=\s*(?:async\s*)?\(/);
    if (mArrow) return mArrow[1];
    
    // Check function name( or async function name(
    const mFunc = line.match(/(?:async\s+)?function\s+([a-zA-Z0-9_]+)\s*\(/);
    if (mFunc) return mFunc[1];

    // Check python def name(
    const mDef = line.match(/def\s+([a-zA-Z0-9_]+)\s*\(/);
    if (mDef) return mDef[1];
  }
  return 'top-level';
}

function isInsideTransaction(fileContent, matchIndex, isPython) {
  if (isPython) return true; // ml/anomaly_detector.py commits transaction at end
  // In JS, check if 'beginTransaction' is called before this query in the enclosing function
  const upTo = fileContent.slice(0, matchIndex);
  const lines = upTo.split('\n');
  const funcName = findNearestFunction(lines, lines.length - 1);
  // Find where this function starts
  let funcStartLine = 0;
  for (let j = lines.length - 1; j >= 0; j--) {
    if (lines[j].includes(funcName)) {
      funcStartLine = j;
      break;
    }
  }
  const funcText = lines.slice(funcStartLine).join('\n');
  // If connection.beginTransaction() or connection.query is used in this scope
  const lookAhead = fileContent.slice(matchIndex, matchIndex + 300);
  return funcText.includes('beginTransaction()') || lookAhead.includes('connection.query') || upTo.slice(Math.max(0, matchIndex - 100)).includes('connection.query');
}

const allEntries = [];
const fileCounts = {};
const tagCounts = {
  'uses JOIN': 0,
  'uses GROUP BY or an aggregate': 0,
  'uses subquery': 0,
  'inside transaction': 0
};

for (const f of allFiles) {
  const content = fs.readFileSync(f, 'utf8');
  const lines = content.split('\n');
  const isPy = f.endsWith('.py');
  const literals = extractStringLiterals(content, isPy);

  for (const lit of literals) {
    const trimmed = lit.text.trim();
    const isSql = /^(SELECT|INSERT|UPDATE|DELETE|ALTER|CREATE|START TRANSACTION)\b/i.test(trimmed) ||
                  /^(COMMIT|ROLLBACK)(?:\s*;|\s*$|\s+WORK)/i.test(trimmed);

    if (isSql) {
      const lineNo = content.slice(0, lit.index).split('\n').length;
      const funcName = findNearestFunction(lines, lineNo - 1);

      const usesJoin = /\b(JOIN|LEFT JOIN|RIGHT JOIN|INNER JOIN|CROSS JOIN)\b/i.test(trimmed);
      const usesAgg = /\bGROUP BY\b/i.test(trimmed) || /\b(COUNT|SUM|AVG|MIN|MAX)\s*\(/i.test(trimmed);
      const usesSubquery = /\(\s*SELECT\b/i.test(trimmed);
      const insideTx = isInsideTransaction(content, lit.index, isPy);

      if (usesJoin) tagCounts['uses JOIN']++;
      if (usesAgg) tagCounts['uses GROUP BY or an aggregate']++;
      if (usesSubquery) tagCounts['uses subquery']++;
      if (insideTx) tagCounts['inside transaction']++;

      fileCounts[f] = (fileCounts[f] || 0) + 1;

      allEntries.push({
        file: f,
        line: lineNo,
        func: funcName,
        sql: trimmed,
        tags: {
          'uses JOIN': usesJoin,
          'uses GROUP BY or an aggregate': usesAgg,
          'uses subquery': usesSubquery,
          'inside transaction': insideTx
        }
      });
    }
  }
}

// Generate query_inventory.md
let md = `# Query Inventory\n\n`;
md += `Generated by \`extract_queries.js\`.\n\n`;
md += `## Summary Statistics\n`;
md += `- **Total Statements**: ${allEntries.length}\n`;
md += `- **Statements using JOIN**: ${tagCounts['uses JOIN']}\n`;
md += `- **Statements using GROUP BY or an aggregate**: ${tagCounts['uses GROUP BY or an aggregate']}\n`;
md += `- **Statements using subquery**: ${tagCounts['uses subquery']}\n`;
md += `- **Statements inside transaction**: ${tagCounts['inside transaction']}\n\n`;

md += `### Counts Per File\n`;
for (const [file, count] of Object.entries(fileCounts)) {
  md += `- \`${file}\`: ${count}\n`;
}
md += `\n---\n\n`;

allEntries.forEach((entry, idx) => {
  md += `### Entry ${idx + 1}\n`;
  md += `- **File**: \`${entry.file}\`\n`;
  md += `- **Line**: ${entry.line}\n`;
  md += `- **Function**: \`${entry.func}\`\n`;
  const activeTags = Object.entries(entry.tags)
    .filter(([_, v]) => v)
    .map(([k, _]) => k);
  md += `- **Tags**: ${activeTags.length > 0 ? activeTags.join(', ') : 'none'}\n`;
  md += `- **SQL**:\n\`\`\`sql\n${entry.sql}\n\`\`\`\n\n`;
});

const outPath = path.join(process.env.HOME || '/Users/samarthnakate', 'payroll/docs/query_inventory.md');
fs.writeFileSync(outPath, md, 'utf8');

// Print output for user
console.log('=== SUMMARY COUNTS ===');
console.log(`Total Statements: ${allEntries.length}`);
console.log('\n--- Counts Per File ---');
for (const [file, count] of Object.entries(fileCounts)) {
  console.log(`${file}: ${count}`);
}
console.log('\n--- Counts Per Tag ---');
for (const [tag, count] of Object.entries(tagCounts)) {
  console.log(`${tag}: ${count}`);
}
