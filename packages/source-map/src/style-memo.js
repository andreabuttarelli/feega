const sizeOf = (sheet) => {
  try {
    return sheet.cssRules.length;
  } catch {
    return 0;
  }
};

const same = (a, b) => a.length === b.length && a.every((each, i) => each === b[i]);

export function perStyles(build) {
  const kept = new WeakMap();

  return (doc) => {
    const sheets = [...doc.styleSheets];
    const sizes = sheets.map(sizeOf);
    const last = kept.get(doc);
    if (last && same(last.sheets, sheets) && same(last.sizes, sizes)) {
      return last.value;
    }
    const value = build(doc);
    kept.set(doc, { sheets, sizes, value });

    return value;
  };
}
