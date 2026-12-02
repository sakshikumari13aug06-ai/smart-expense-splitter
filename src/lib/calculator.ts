export type CalcOperator = "+" | "-" | "×" | "÷";

export interface CalculatorState {
  display: string;
  accumulator: number | null;
  pendingOperator: CalcOperator | null;
  waitingForOperand: boolean;
  expression: string;
  error: string | null;
}

export const INITIAL_CALCULATOR_STATE: CalculatorState = {
  display: "0",
  accumulator: null,
  pendingOperator: null,
  waitingForOperand: false,
  expression: "",
  error: null,
};

function roundSafe(num: number): number {
  return Math.round((num + Number.EPSILON) * 1e10) / 1e10;
}

export function formatCalculatorNumber(num: number): string {
  const rounded = roundSafe(num);
  if (!Number.isFinite(rounded)) return "Error";
  return String(rounded);
}

function applyOperator(a: number, b: number, op: CalcOperator): number {
  switch (op) {
    case "+":
      return roundSafe(a + b);
    case "-":
      return roundSafe(a - b);
    case "×":
      return roundSafe(a * b);
    case "÷":
      if (b === 0) {
        throw new Error("Cannot divide by zero");
      }
      return roundSafe(a / b);
  }
}

export function inputCalculatorDigit(
  state: CalculatorState,
  digit: string,
): CalculatorState {
  if (!/^[0-9]$/.test(digit)) return state;
  if (state.error) {
    return {
      ...INITIAL_CALCULATOR_STATE,
      display: digit,
    };
  }
  if (state.waitingForOperand) {
    return {
      ...state,
      display: digit,
      waitingForOperand: false,
    };
  }
  if (state.display === "0") {
    return { ...state, display: digit };
  }
  if (state.display.replace(".", "").length >= 14) {
    return state;
  }
  return { ...state, display: `${state.display}${digit}` };
}

export function inputCalculatorDecimal(state: CalculatorState): CalculatorState {
  if (state.error) {
    return { ...INITIAL_CALCULATOR_STATE, display: "0." };
  }
  if (state.waitingForOperand) {
    return {
      ...state,
      display: "0.",
      waitingForOperand: false,
    };
  }
  if (state.display.includes(".")) return state;
  return { ...state, display: `${state.display}.` };
}

export function deleteCalculatorDigit(state: CalculatorState): CalculatorState {
  if (state.error) return INITIAL_CALCULATOR_STATE;
  if (state.waitingForOperand) return state;
  if (state.display.length <= 1) {
    return { ...state, display: "0" };
  }
  const next = state.display.slice(0, -1);
  return { ...state, display: next === "-" ? "0" : next };
}

export function clearCalculator(): CalculatorState {
  return { ...INITIAL_CALCULATOR_STATE };
}

export function applyCalculatorOperator(
  state: CalculatorState,
  nextOperator: CalcOperator,
): CalculatorState {
  if (state.error) return state;
  const inputValue = Number.parseFloat(state.display);
  if (Number.isNaN(inputValue)) return state;

  if (state.accumulator === null) {
    return {
      ...state,
      accumulator: inputValue,
      pendingOperator: nextOperator,
      waitingForOperand: true,
      expression: `${formatCalculatorNumber(inputValue)} ${nextOperator}`,
    };
  }

  if (state.waitingForOperand) {
    return {
      ...state,
      pendingOperator: nextOperator,
      expression: `${formatCalculatorNumber(state.accumulator)} ${nextOperator}`,
    };
  }

  try {
    const result = state.pendingOperator
      ? applyOperator(state.accumulator, inputValue, state.pendingOperator)
      : inputValue;
    return {
      display: formatCalculatorNumber(result),
      accumulator: result,
      pendingOperator: nextOperator,
      waitingForOperand: true,
      expression: `${formatCalculatorNumber(result)} ${nextOperator}`,
      error: null,
    };
  } catch (err) {
    return {
      ...INITIAL_CALCULATOR_STATE,
      display: "Error",
      error: (err as Error).message,
    };
  }
}

export function evaluateCalculator(state: CalculatorState): CalculatorState {
  if (state.error || state.pendingOperator === null || state.accumulator === null) {
    return state;
  }
  const inputValue = Number.parseFloat(state.display);
  if (Number.isNaN(inputValue)) return state;

  try {
    const result = applyOperator(state.accumulator, inputValue, state.pendingOperator);
    return {
      display: formatCalculatorNumber(result),
      accumulator: null,
      pendingOperator: null,
      waitingForOperand: true,
      expression: `${formatCalculatorNumber(state.accumulator)} ${state.pendingOperator} ${formatCalculatorNumber(inputValue)} =`,
      error: null,
    };
  } catch (err) {
    return {
      ...INITIAL_CALCULATOR_STATE,
      display: "Error",
      error: (err as Error).message,
    };
  }
}

/**
 * Resolves any pending operation (if user clicks "Use Amount" without pressing "=")
 * and formats a positive currency amount with 2 decimal places.
 */
export function resolveCalculatorExpenseAmount(state: CalculatorState): string | null {
  const finalState =
    state.pendingOperator && !state.waitingForOperand
      ? evaluateCalculator(state)
      : state;
  if (finalState.error) return null;
  const num = Number.parseFloat(finalState.display);
  if (!Number.isFinite(num) || num <= 0) return null;
  return (Math.round(num * 100) / 100).toFixed(2);
}
