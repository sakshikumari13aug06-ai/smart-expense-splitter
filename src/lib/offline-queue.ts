export interface QueuedOfflineExpense {
  localId: string;
  groupId: string;
  payload: Record<string, unknown>;
  description: string;
  amount: string;
  queuedAt: string;
}

const STORAGE_KEY = "settleflow.offlineExpenseQueue.v1";

function readAllQueued(): QueuedOfflineExpense[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedOfflineExpense[]) : [];
  } catch {
    return [];
  }
}

function writeAllQueued(items: QueuedOfflineExpense[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function getOfflineExpensesForGroup(
  groupId: string,
): QueuedOfflineExpense[] {
  return readAllQueued().filter((item) => item.groupId === groupId);
}

export function enqueueOfflineExpense(input: {
  groupId: string;
  payload: Record<string, unknown>;
  description: string;
  amount: string;
}): QueuedOfflineExpense {
  const entry: QueuedOfflineExpense = {
    localId: `offline_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    groupId: input.groupId,
    payload: input.payload,
    description: input.description,
    amount: input.amount,
    queuedAt: new Date().toISOString(),
  };
  const all = readAllQueued();
  all.push(entry);
  writeAllQueued(all);
  return entry;
}

export function removeOfflineExpense(localId: string): void {
  const next = readAllQueued().filter((item) => item.localId !== localId);
  writeAllQueued(next);
}
