function safeTextCell(value) {
  const text = String(value ?? '');
  return /^[\s]*[=+@\-]/.test(text) ? `'${text}` : text;
}

function csvCell(value, { text = false } = {}) {
  const source = text ? safeTextCell(value) : String(value ?? '');
  return `"${source.replace(/"/g, '""')}"`;
}

export function buildExpenseCsv({ tripName, expenses, headers, categoryLabels }) {
  const rows = [[
    headers.trip,
    headers.date,
    headers.category,
    headers.amount,
    headers.currency,
    headers.note,
  ]];

  for (const expense of expenses || []) {
    rows.push([
      safeTextCell(tripName),
      expense.date,
      safeTextCell(categoryLabels[expense.category] || expense.category),
      Number(expense.amount).toFixed(2),
      expense.currency,
      safeTextCell(expense.note),
    ]);
  }

  return `\uFEFF${rows.map(row => row.map((value, index) => csvCell(value, { text: [0, 2, 5].includes(index) })).join(',')).join('\r\n')}`;
}
