// Licence text → identifier, for repos where GitHub reports NOASSERTION.
// MIT verbatim → "MIT"; MIT + Commons Clause with the "as part of an application/website" grant →
// "MIT + Commons Clause" (allowlisted, same terms as React Bits); other Commons Clause → its own class.
export function classifyLicenceText(text) {
  const t = text.replace(/\*\*/g, "").replace(/\s+/g, " ");
  if (/Commons Clause/i.test(t) && /as part of an? (application|website)/i.test(t)) return "MIT + Commons Clause";
  if (/Commons Clause/i.test(t)) return "Commons Clause (other)";
  const mitGrant = /Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files \(the "Software"\), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and\/or sell copies/i;
  if (mitGrant.test(t) && !/(except|provided that you do not|may not|must not|shall not)\b(?![^.]*(above copyright notice))/i.test(t.split("THE SOFTWARE IS PROVIDED")[0].replace(/The above copyright notice[^.]*\./i, ""))) return "MIT";
  return "other";
}
