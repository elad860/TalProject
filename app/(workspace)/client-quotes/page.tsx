"use client";

import { useEffect, useState } from "react";
import { Download, Printer, Trash2 } from "lucide-react";
import { hasSupabaseCredentials, supabase } from "@/lib/supabase-client";
import type { QuoteRecord } from "@/lib/quote-types";

const formatMoney = (value: number) =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value >= 0 ? value : Math.abs(value))
    .replace(/^/, value < 0 ? "-₪" : "₪");

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

const HOURS_PER_MINUTE = 1 / 60;
const BANK_MINUTES_PER_UNIT = 1.5;
const CREDIT_CARD_MINUTES_PER_UNIT = 1.5;
const CLASSIFICATION_MINUTES_PER_UNIT = 0.5;

export default function ClientQuotesPage() {
  const [quotes, setQuotes] = useState<QuoteRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const fetchQuotes = async () => {
      if (!supabase) {
        setErrorMessage(
          "Supabase credentials are missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
        );
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setErrorMessage(null);

      const {
        data: { user },
        error: userErr,
      } = await supabase.auth.getUser();
      if (userErr || !user) {
        setErrorMessage("יש להתחבר כדי לצפות בהצעות.");
        setIsLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("quotes")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) {
        setErrorMessage(`Could not fetch quotes: ${error.message}`);
        setIsLoading(false);
        return;
      }

      setQuotes((data ?? []) as QuoteRecord[]);
      setIsLoading(false);
    };

    void fetchQuotes();
  }, []);

  const handleDeleteQuote = async (id: string) => {
    if (!supabase) return;

    setDeletingId(id);
    setErrorMessage(null);

    const { error } = await supabase.from("quotes").delete().eq("id", id);

    if (error) {
      setErrorMessage(`Could not delete quote: ${error.message}`);
      setDeletingId(null);
      return;
    }

    setQuotes((prev) => prev.filter((quote) => quote.id !== id));
    setDeletingId(null);
  };

  const handlePrintQuote = (quote: QuoteRecord) => {
    const bankHours = Number(quote.annual_bank_rows) * BANK_MINUTES_PER_UNIT * HOURS_PER_MINUTE;
    const creditCardHours =
      Number(quote.annual_credit_card_rows) * CREDIT_CARD_MINUTES_PER_UNIT * HOURS_PER_MINUTE;
    const classificationHours =
      Number(quote.annual_classifications) * CLASSIFICATION_MINUTES_PER_UNIT * HOURS_PER_MINUTE;

    const printWindow = window.open("", "_blank", "noopener,noreferrer,width=900,height=700");
    if (!printWindow) return;

    printWindow.document.write(`
      <html>
        <head>
          <title>Quote - ${quote.client_name}</title>
          <style>
            body { font-family: Arial, sans-serif; color: #0f172a; margin: 32px; }
            .header { border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 24px; }
            .title { font-size: 28px; font-weight: 700; margin: 0; }
            .meta { margin-top: 6px; color: #334155; font-size: 14px; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; }
            .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px; }
            .label { margin: 0; color: #475569; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; }
            .value { margin: 6px 0 0; font-size: 20px; font-weight: 700; }
            table { width: 100%; border-collapse: collapse; margin-top: 16px; }
            th, td { border-bottom: 1px solid #e2e8f0; text-align: left; padding: 10px 0; font-size: 14px; }
            th { color: #475569; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; }
            .final { margin-top: 24px; padding: 16px; border: 1px solid #0f172a; border-radius: 8px; }
          </style>
        </head>
        <body>
          <div class="header">
            <p class="title">Quote Engine Advisory</p>
            <p class="meta">Formal annual quote document</p>
          </div>
          <div class="grid">
            <div class="card">
              <p class="label">Client</p>
              <p class="value">${quote.client_name}</p>
            </div>
            <div class="card">
              <p class="label">Created</p>
              <p class="value">${formatDate(quote.created_at)}</p>
            </div>
          </div>
          <h3>Annual Hours Breakdown</h3>
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th>Annual Hours</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>Bank Rows</td><td>${bankHours.toFixed(2)}</td></tr>
              <tr><td>Credit Card Rows</td><td>${creditCardHours.toFixed(2)}</td></tr>
              <tr><td>Classifications</td><td>${classificationHours.toFixed(2)}</td></tr>
              <tr><td><strong>Total Hours</strong></td><td><strong>${Number(quote.total_hours).toFixed(2)}</strong></td></tr>
            </tbody>
          </table>
          <div class="final">
            <p class="label">Final Annual Price</p>
            <p class="value">${formatMoney(Number(quote.final_quote))}</p>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
          Client Quotes
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-100">
          Saved Quotes
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Review and manage all saved quote calculations.
        </p>
      </header>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        {!hasSupabaseCredentials ? (
          <p className="text-sm text-amber-300">
            Set Supabase env variables to load saved quotes.
          </p>
        ) : null}
        {errorMessage ? <p className="mb-4 text-sm text-rose-300">{errorMessage}</p> : null}

        {isLoading ? (
          <div className="flex items-center gap-3 text-sm text-slate-300">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
            Loading quotes...
          </div>
        ) : quotes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/40 px-4 py-10 text-center">
            <Download className="mx-auto h-7 w-7 text-slate-500" />
            <p className="mt-3 text-sm font-medium text-slate-200">No quotes saved yet</p>
            <p className="mt-1 text-sm text-slate-400">
              Create and save a quote from the Dashboard to see it here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm text-slate-200">
              <thead className="text-xs uppercase tracking-wider text-slate-400">
                <tr className="border-b border-slate-800">
                  <th className="px-3 py-3">Client Name</th>
                  <th className="px-3 py-3">Total Hours</th>
                  <th className="px-3 py-3">Final Quote</th>
                  <th className="px-3 py-3">Created</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {quotes.map((quote) => (
                  <tr key={quote.id} className="border-b border-slate-900">
                    <td className="px-3 py-3 font-medium text-slate-100">{quote.client_name}</td>
                    <td className="px-3 py-3">{Number(quote.total_hours).toFixed(2)}</td>
                    <td className="px-3 py-3">{formatMoney(Number(quote.final_quote))}</td>
                    <td className="px-3 py-3 text-xs text-slate-400">{formatDate(quote.created_at)}</td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handlePrintQuote(quote)}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 px-3 py-1.5 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/10"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Print Quote
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuote(quote.id)}
                          disabled={deletingId === quote.id}
                          className="inline-flex items-center gap-2 rounded-lg border border-rose-500/50 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {deletingId === quote.id ? (
                            <>
                              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-rose-300 border-t-transparent" />
                              Deleting...
                            </>
                          ) : (
                            <>
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
