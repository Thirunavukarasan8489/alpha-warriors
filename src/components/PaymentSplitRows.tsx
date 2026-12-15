"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { formatPaise, rupeesToPaise } from "@/lib/money";

export interface SplitModeRow {
  mode: "cash" | "upi" | "card" | "bank" | "other";
  amount: number; // in paise
}

interface PaymentSplitRowsProps {
  totalTargetAmount?: number; // in paise
  totalPaise?: number; // alias in paise
  rows: SplitModeRow[];
  onChange: (newRows: SplitModeRow[]) => void;
  onTargetAmountChange?: (newTargetPaise: number) => void;
  className?: string;
}

export function PaymentSplitRows({
  totalTargetAmount,
  totalPaise,
  rows,
  onChange,
  onTargetAmountChange,
  className = "",
}: PaymentSplitRowsProps) {
  const target = totalTargetAmount ?? totalPaise ?? 0;
  const currentSum = rows.reduce((acc, r) => acc + (r.amount || 0), 0);
  const remaining = target - currentSum;
  const isBalanced = remaining === 0;

  const handleModeChange = (index: number, mode: SplitModeRow["mode"]) => {
    const next = [...rows];
    next[index] = { ...next[index], mode };
    onChange(next);
  };

  const handleAmountChange = (index: number, rupeesStr: string) => {
    const paise = rupeesToPaise(rupeesStr);
    const next = [...rows];
    next[index] = { ...next[index], amount: paise };
    onChange(next);
  };

  const handleAddRow = () => {
    const availableModes: SplitModeRow["mode"][] = ["upi", "cash", "card", "bank", "other"];
    const usedModes = new Set(rows.map((r) => r.mode));
    const nextMode = availableModes.find((m) => !usedModes.has(m)) || "other";

    onChange([...rows, { mode: nextMode, amount: Math.max(0, remaining) }]);
  };

  const handleRemoveRow = (index: number) => {
    if (rows.length <= 1) return;
    const next = rows.filter((_, i) => i !== index);
    onChange(next);
  };

  const handleAutoBalanceToTarget = () => {
    let excess = currentSum - target;
    if (excess <= 0) return;

    const next = [...rows];
    for (let i = next.length - 1; i >= 0 && excess > 0; i--) {
      if (next.length > 1 && next[i].amount <= excess) {
        excess -= next[i].amount;
        next.splice(i, 1);
      } else {
        next[i] = { ...next[i], amount: Math.max(0, next[i].amount - excess) };
        excess = 0;
      }
    }
    onChange(next);
  };

  const handleAutoFillRemaining = () => {
    if (remaining <= 0) return;
    const next = [...rows];
    if (next.length > 0) {
      const lastIdx = next.length - 1;
      next[lastIdx] = { ...next[lastIdx], amount: next[lastIdx].amount + remaining };
      onChange(next);
    } else {
      onChange([{ mode: "cash", amount: remaining }]);
    }
  };

  return (
    <div className={`space-y-3 ${className}`}>
      <div className="flex items-center justify-between text-xs font-semibold text-gray-600 uppercase tracking-wider">
        <span>Payment Mode Splits</span>
        <span className={isBalanced ? "text-emerald-700 font-bold" : "text-amber-600 font-bold"}>
          Total: {formatPaise(currentSum)} / {formatPaise(target)}
        </span>
      </div>

      <div className="space-y-2">
        {rows.map((row, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <select
              aria-label={`Payment mode ${idx + 1}`}
              value={row.mode}
              onChange={(e) => handleModeChange(idx, e.target.value as SplitModeRow["mode"])}
              className="px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium"
            >
              <option value="upi">UPI / GPay / PhonePe</option>
              <option value="cash">Cash</option>
              <option value="card">Debit / Credit Card</option>
              <option value="bank">Bank Transfer / NEFT</option>
              <option value="other">Other</option>
            </select>

            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 text-sm font-semibold">
                ₹
              </span>
              <input
                type="number"
                min="0"
                step="any"
                value={row.amount ? row.amount / 100 : ""}
                onChange={(e) => handleAmountChange(idx, e.target.value)}
                placeholder="0"
                className="w-full pl-7 pr-3 py-2 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium"
              />
            </div>

            {rows.length > 1 && (
              <button
                type="button"
                onClick={() => handleRemoveRow(idx)}
                className="p-2 text-gray-600 hover:text-rose-600 rounded-xl hover:bg-rose-50 transition cursor-pointer"
                title="Remove mode"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between">
          {rows.length < 4 && (
            <button
              type="button"
              onClick={handleAddRow}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-700 hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Split across another mode
            </button>
          )}

          {!isBalanced && (
            <span className="text-xs text-rose-600 font-bold ml-auto">
              {remaining > 0
                ? `₹${(remaining / 100).toLocaleString("en-IN")} remaining to allocate`
                : `₹${(Math.abs(remaining) / 100).toLocaleString("en-IN")} over allocated`}
            </span>
          )}
        </div>

        {/* Quick Balance / Sync Actions Bar */}
        {!isBalanced && (
          <div className="p-2.5 bg-rose-50/70 border border-rose-200/80 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-rose-800 font-medium text-[11px]">
              {remaining > 0
                ? "Splits do not cover the full amount paid today."
                : "Payment splits exceed the amount paid today."}
            </span>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={remaining > 0 ? handleAutoFillRemaining : handleAutoBalanceToTarget}
                className="px-2.5 py-1 bg-white text-gray-800 hover:bg-gray-100 border border-gray-300 rounded-lg font-bold shadow-2xs transition cursor-pointer"
              >
                {remaining > 0
                  ? `+ Auto-fill remaining ₹${(remaining / 100).toLocaleString("en-IN")}`
                  : `Auto-fit to ₹${(target / 100).toLocaleString("en-IN")}`}
              </button>

              {onTargetAmountChange && currentSum > 0 && (
                <button
                  type="button"
                  onClick={() => onTargetAmountChange(currentSum)}
                  className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg font-bold shadow-2xs transition cursor-pointer"
                >
                  Set Paid Today to ₹{(currentSum / 100).toLocaleString("en-IN")}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

