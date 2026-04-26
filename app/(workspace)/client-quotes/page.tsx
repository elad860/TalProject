"use client";

import { useEffect, useState } from "react";
import { Download, Link as LinkIcon, Trash2 } from "lucide-react";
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

  const handleDownloadPdf = (quote: QuoteRecord) => {
    if (!quote.pdf_url) {
      setErrorMessage("לא נמצא PDF להצעה זו.");
      return;
    }
    window.open(quote.pdf_url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-6" dir="rtl">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              הצעות לקוח
            </p>
            <h1 className="mt-2 text-2xl font-semibold text-[#161b46]">
              הצעות שמורות
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              צפייה, הורדה ומחיקה של כל ההצעות השמורות שלך.
            </p>
          </div>
          <img src="/logo.png" alt="Tal Kidishman" className="h-10 w-auto rounded-md object-contain" />
        </div>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        {!hasSupabaseCredentials ? (
          <p className="text-sm text-amber-300">
            Set Supabase env variables to load saved quotes.
          </p>
        ) : null}
        {errorMessage ? <p className="mb-4 text-sm text-rose-300">{errorMessage}</p> : null}

        {isLoading ? (
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-500 border-t-transparent" />
            טוען הצעות...
          </div>
        ) : quotes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
            <Download className="mx-auto h-7 w-7 text-slate-500" />
            <p className="mt-3 text-sm font-medium text-[#161b46]">אין עדיין הצעות שמורות</p>
            <p className="mt-1 text-sm text-slate-500">
              צור ושמור הצעה בדף תמחור חברות והיא תופיע כאן.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-right text-sm text-[#161b46]">
              <thead className="text-xs uppercase tracking-wider text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="px-3 py-3">שם לקוח</th>
                  <th className="px-3 py-3">סה"כ שעות</th>
                  <th className="px-3 py-3">הצעת מחיר</th>
                  <th className="px-3 py-3">נוצר בתאריך</th>
                  <th className="px-3 py-3 text-left">פעולות</th>
                </tr>
              </thead>
              <tbody>
                {quotes.map((quote) => (
                  <tr key={quote.id} className="border-b border-slate-100">
                    <td className="px-3 py-3 font-medium text-[#161b46]">{quote.client_name}</td>
                    <td className="px-3 py-3">{Number(quote.total_hours).toFixed(2)}</td>
                    <td className="px-3 py-3">{formatMoney(Number(quote.final_quote))}</td>
                    <td className="px-3 py-3 text-xs text-slate-500">{formatDate(quote.created_at)}</td>
                    <td className="px-3 py-3 text-left">
                      <div className="flex justify-start gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(quote)}
                          disabled={!quote.pdf_url}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#168db8]/40 px-3 py-1.5 text-xs font-semibold text-[#168db8] transition hover:bg-[#168db8]/10 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <LinkIcon className="h-3.5 w-3.5" />
                          הורדת PDF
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
                              מוחק...
                            </>
                          ) : (
                            <>
                              <Trash2 className="h-3.5 w-3.5" />
                              מחיקה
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
