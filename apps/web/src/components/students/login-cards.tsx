"use client";

/**
 * LoginCards
 *
 * Printable login cards for new students: name, username, password and a QR
 * code that opens the student login page with the username filled in. The
 * password is never in the QR code. Shown over the page; printing prints only
 * the cards.
 */

import { Printer, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";

export interface LoginCard {
  id: string;
  name: string;
  username: string;
  password: string;
}

export function LoginCards({ cards, circleName, onClose }: { cards: LoginCard[]; circleName?: string; onClose: () => void }) {
  const t = useTranslations("StudentImport");
  const locale = useLocale();
  const [qr, setQr] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    const origin = window.location.origin;
    Promise.all(
      cards.map(async (c) => {
        const url = `${origin}/${locale}/student-login?u=${encodeURIComponent(c.username)}`;
        return [c.id, await QRCode.toDataURL(url, { margin: 1, width: 160 })] as const;
      }),
    ).then((pairs) => {
      if (!cancelled) setQr(Object.fromEntries(pairs));
    });
    return () => {
      cancelled = true;
    };
  }, [cards, locale]);

  // Printing shows only the cards (see .printing-cards in globals.css)
  useEffect(() => {
    document.body.classList.add("printing-cards");
    return () => document.body.classList.remove("printing-cards");
  }, []);

  return createPortal(
    <div id="login-cards" className="fixed inset-0 z-50 overflow-auto bg-background p-4 print:static print:p-0">
      <div className="mb-4 flex items-center justify-between gap-2 print:hidden">
        <div>
          <h2 className="text-lg font-semibold">{t("cardsTitle", { count: cards.length })}</h2>
          <p className="text-sm text-muted-foreground">{t("cardsHint")}</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => window.print()}>
            <Printer className="me-2 h-4 w-4" />
            {t("print")}
          </Button>
          <Button variant="outline" size="icon" onClick={onClose} aria-label={t("closeCards")}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 print:grid-cols-2 print:gap-2">
        {cards.map((c) => (
          <div key={c.id} className="flex items-center gap-3 rounded-lg border p-3 break-inside-avoid">
            {qr[c.id] ? (
              // eslint-disable-next-line @next/next/no-img-element -- a generated data URL
              <img src={qr[c.id]} alt={t("qrAlt", { name: c.name })} className="h-24 w-24 shrink-0" />
            ) : (
              <div className="h-24 w-24 shrink-0 rounded bg-muted" />
            )}
            <div className="min-w-0 space-y-1 text-sm">
              <p className="truncate text-base font-semibold">{c.name}</p>
              {circleName && <p className="truncate text-xs text-muted-foreground">{circleName}</p>}
              <p>
                {t("username")}: <span className="font-mono font-semibold" dir="ltr">{c.username}</span>
              </p>
              <p>
                {t("password")}: <span className="font-mono font-semibold" dir="ltr">{c.password}</span>
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
}
