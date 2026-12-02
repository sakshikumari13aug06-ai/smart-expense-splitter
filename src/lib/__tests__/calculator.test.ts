import { describe, expect, it } from "vitest";
import {
  applyCalculatorOperator,
  clearCalculator,
  deleteCalculatorDigit,
  evaluateCalculator,
  INITIAL_CALCULATOR_STATE,
  inputCalculatorDecimal,
  inputCalculatorDigit,
  resolveCalculatorExpenseAmount,
} from "../calculator";

describe("Group bill calculator engine", () => {
  it("computes addition, subtraction, multiplication, and division accurately", () => {
    // 450 + 250 = 700
    let s = inputCalculatorDigit(INITIAL_CALCULATOR_STATE, "4");
    s = inputCalculatorDigit(s, "5");
    s = inputCalculatorDigit(s, "0");
    s = applyCalculatorOperator(s, "+");
    s = inputCalculatorDigit(s, "2");
    s = inputCalculatorDigit(s, "5");
    s = inputCalculatorDigit(s, "0");
    s = evaluateCalculator(s);
    expect(s.display).toBe("700");

    // 700 - 100.5 = 599.5
    s = applyCalculatorOperator(s, "-");
    s = inputCalculatorDigit(s, "1");
    s = inputCalculatorDigit(s, "0");
    s = inputCalculatorDigit(s, "0");
    s = inputCalculatorDecimal(s);
    s = inputCalculatorDigit(s, "5");
    s = evaluateCalculator(s);
    expect(s.display).toBe("599.5");

    // 599.5 × 2 = 1199
    s = applyCalculatorOperator(s, "×");
    s = inputCalculatorDigit(s, "2");
    s = evaluateCalculator(s);
    expect(s.display).toBe("1199");

    // 1199 ÷ 4 = 299.75
    s = applyCalculatorOperator(s, "÷");
    s = inputCalculatorDigit(s, "4");
    s = evaluateCalculator(s);
    expect(s.display).toBe("299.75");
    expect(resolveCalculatorExpenseAmount(s)).toBe("299.75");
  });

  it("handles decimal input cleanly and avoids duplicate decimal points", () => {
    let s = inputCalculatorDecimal(INITIAL_CALCULATOR_STATE);
    expect(s.display).toBe("0.");
    s = inputCalculatorDigit(s, "2");
    s = inputCalculatorDecimal(s);
    s = inputCalculatorDigit(s, "5");
    expect(s.display).toBe("0.25");
    expect(resolveCalculatorExpenseAmount(s)).toBe("0.25");
  });

  it("handles backspace delete and clear reliably", () => {
    let s = inputCalculatorDigit(INITIAL_CALCULATOR_STATE, "1");
    s = inputCalculatorDigit(s, "2");
    s = inputCalculatorDigit(s, "3");
    s = deleteCalculatorDigit(s);
    expect(s.display).toBe("12");
    s = deleteCalculatorDigit(s);
    s = deleteCalculatorDigit(s);
    expect(s.display).toBe("0");

    s = clearCalculator();
    expect(s).toEqual(INITIAL_CALCULATOR_STATE);
  });

  it("handles division by zero with error state and recovers cleanly", () => {
    let s = inputCalculatorDigit(INITIAL_CALCULATOR_STATE, "5");
    s = applyCalculatorOperator(s, "÷");
    s = inputCalculatorDigit(s, "0");
    s = evaluateCalculator(s);
    expect(s.display).toBe("Error");
    expect(s.error).toContain("divide by zero");
    expect(resolveCalculatorExpenseAmount(s)).toBeNull();

    // Pressing digit recovers cleanly
    s = inputCalculatorDigit(s, "9");
    expect(s.error).toBeNull();
    expect(s.display).toBe("9");
  });

  it("evaluates pending expressions automatically on Use Amount and rejects <= 0", () => {
    let s = inputCalculatorDigit(INITIAL_CALCULATOR_STATE, "2");
    s = inputCalculatorDigit(s, "5");
    s = applyCalculatorOperator(s, "×");
    s = inputCalculatorDigit(s, "4");
    expect(resolveCalculatorExpenseAmount(s)).toBe("100.00");

    expect(resolveCalculatorExpenseAmount(INITIAL_CALCULATOR_STATE)).toBeNull();
  });
});
