declare const camxes: {
  parse(text: string): unknown;
  SyntaxError: new (...args: unknown[]) => Error;
};
export default camxes;
