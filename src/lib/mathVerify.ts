const CONSTANTS: Record<string, number> = { pi: Math.PI, g: 9.8 };

type Token = { type: "num" | "ident" | "op" | "lparen" | "rparen"; value: string };

function tokenize(formula: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  const s = formula.trim();
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      tokens.push({ type: "num", value: s.slice(i, j) });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      let j = i;
      while (j < s.length && /[a-zA-Z_0-9]/.test(s[j])) j++;
      tokens.push({ type: "ident", value: s.slice(i, j) });
      i = j;
      continue;
    }
    if (c === "(") {
      tokens.push({ type: "lparen", value: c });
      i++;
      continue;
    }
    if (c === ")") {
      tokens.push({ type: "rparen", value: c });
      i++;
      continue;
    }
    if ("+-*/^".includes(c)) {
      tokens.push({ type: "op", value: c });
      i++;
      continue;
    }
    return null; // unrecognized character — refuse rather than guess
  }
  return tokens;
}

/**
 * A deliberately small, restricted recursive-descent evaluator for the formulas the
 * verification model proposes — numbers, + - * / ^, parentheses, unary minus, sqrt(),
 * and variable substitution from `givens` (plus pi/g as defaults). Never eval()/Function():
 * that's the actual safety property this exists for. Returns null on anything it can't
 * confidently parse or an unknown identifier, rather than guessing.
 */
export function evaluateFormula(formula: string, givens: Record<string, number>): number | null {
  // The model sometimes answers with "v = sqrt(2*g*h)" instead of a bare expression —
  // strip a leading "identifier =" assignment prefix before parsing (structurally safe,
  // doesn't change the expression's meaning). Anything else unrecognized — like a stray
  // "±" where "*" was meant — is deliberately NOT guessed at; that would risk computing a
  // confident-looking wrong number instead of correctly failing to verify.
  const cleaned = formula.replace(/^\s*[a-zA-Z_][a-zA-Z_0-9]*\s*=\s*/, "");
  const tokens = tokenize(cleaned.toLowerCase());
  if (!tokens || tokens.length === 0) return null;

  let pos = 0;
  function peek(): Token | undefined {
    return tokens![pos];
  }
  function consume(): Token {
    return tokens![pos++];
  }

  function parseExpr(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (peek()?.type === "op" && (peek()!.value === "+" || peek()!.value === "-")) {
      const op = consume().value;
      const right = parseTerm();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parsePower();
    if (left === null) return null;
    while (peek()?.type === "op" && (peek()!.value === "*" || peek()!.value === "/")) {
      const op = consume().value;
      const right = parsePower();
      if (right === null) return null;
      if (op === "/" && right === 0) return null;
      left = op === "*" ? left * right : left / right;
    }
    return left;
  }

  function parsePower(): number | null {
    const base = parseUnary();
    if (base === null) return null;
    if (peek()?.type === "op" && peek()!.value === "^") {
      consume();
      const exp = parsePower(); // right-associative
      if (exp === null) return null;
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number | null {
    if (peek()?.type === "op" && peek()!.value === "-") {
      consume();
      const val = parseUnary();
      return val === null ? null : -val;
    }
    return parsePrimary();
  }

  function parsePrimary(): number | null {
    const tok = peek();
    if (!tok) return null;

    if (tok.type === "num") {
      consume();
      const n = Number(tok.value);
      return Number.isFinite(n) ? n : null;
    }

    if (tok.type === "lparen") {
      consume();
      const val = parseExpr();
      if (val === null) return null;
      if (peek()?.type !== "rparen") return null;
      consume();
      return val;
    }

    if (tok.type === "ident") {
      consume();
      if (tok.value === "sqrt") {
        if (peek()?.type !== "lparen") return null;
        consume();
        const val = parseExpr();
        if (val === null || val < 0) return null;
        if (peek()?.type !== "rparen") return null;
        consume();
        return Math.sqrt(val);
      }
      if (tok.value in givens) return givens[tok.value];
      if (tok.value in CONSTANTS) return CONSTANTS[tok.value];
      return null; // unknown variable — refuse rather than assume 0 or similar
    }

    return null;
  }

  const result = parseExpr();
  if (pos !== tokens.length) return null; // leftover tokens = malformed expression
  return result !== null && Number.isFinite(result) ? result : null;
}
