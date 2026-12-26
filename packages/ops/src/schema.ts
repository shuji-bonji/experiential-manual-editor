/**
 * 操作の引数を書くための JSON Schema（ここで使う範囲だけ）と、その検査。
 *
 * 操作の一覧（operations.ts）の `args` は、この形で書く。LLM のツール定義の `inputSchema` にそのまま渡せるように、
 * 独自の書き方ではなく JSON Schema のキーワードだけを使う。
 * 検査するキーワード: type・enum・items・minItems・properties・required・additionalProperties・exclusiveMinimum。
 */

export type JsonType = 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object' | 'null';

export interface JsonSchema {
  type?: JsonType | readonly JsonType[];
  description?: string;
  enum?: readonly (string | number | boolean | null)[];
  items?: JsonSchema;
  minItems?: number;
  properties?: Readonly<Record<string, JsonSchema>>;
  required?: readonly string[];
  additionalProperties?: boolean;
  exclusiveMinimum?: number;
}

/** 引数全体のスキーマ。最上位は必ずオブジェクトで、書いていない引数は受け付けない */
export interface ArgsSchema extends JsonSchema {
  type: 'object';
  properties: Readonly<Record<string, JsonSchema>>;
  required: readonly string[];
  additionalProperties: false;
}

const TYPE_NAMES: Record<JsonType, string> = {
  string: '文字列',
  number: '数',
  integer: '整数',
  boolean: 'true か false',
  array: '配列',
  object: 'オブジェクト',
  null: 'null'
};

function isType(value: unknown, type: JsonType): boolean {
  switch (type) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'array':
      return Array.isArray(value);
    case 'object':
      return typeof value === 'object' && value !== null && !Array.isArray(value);
    case 'null':
      return value === null;
  }
}

/**
 * value が schema に合っているかを確かめ、合わない点を日本語の文の配列で返す（合っていれば空）。
 * path は文の中で値を指す名前（例: "args.coords[2]"）。
 */
export function checkSchema(schema: JsonSchema, value: unknown, path: string): string[] {
  const errors: string[] = [];
  if (schema.type !== undefined) {
    const types: readonly JsonType[] = typeof schema.type === 'string' ? [schema.type] : schema.type;
    if (!types.some((t) => isType(value, t))) {
      errors.push(`${path} は${types.map((t) => TYPE_NAMES[t]).join('か')}で指定してください`);
      return errors;
    }
  }
  if (schema.enum && !schema.enum.includes(value as string | number | boolean | null)) {
    errors.push(`${path} は ${schema.enum.map((v) => JSON.stringify(v)).join('・')} のいずれかで指定してください`);
    return errors;
  }
  if (typeof value === 'number' && schema.exclusiveMinimum !== undefined && !(value > schema.exclusiveMinimum)) {
    errors.push(`${path} は ${schema.exclusiveMinimum} より大きい数で指定してください`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${path} は ${schema.minItems} 個以上の要素が必要です`);
    }
    if (schema.items) value.forEach((v, i) => errors.push(...checkSchema(schema.items!, v, `${path}[${i}]`)));
  } else if (typeof value === 'object' && value !== null) {
    const obj = value as Record<string, unknown>;
    for (const key of schema.required ?? []) {
      if (obj[key] === undefined) errors.push(`${path} に ${key} がありません`);
    }
    for (const [key, v] of Object.entries(obj)) {
      const sub = schema.properties?.[key];
      if (!sub) {
        if (schema.additionalProperties === false) errors.push(`${path} に ${key} という項目はありません`);
      } else if (v !== undefined) errors.push(...checkSchema(sub, v, `${path}.${key}`));
    }
  }
  return errors;
}
