"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Smartphone, RefreshCw } from "lucide-react";

interface PairingCode {
  code: string;
  expiresAt: string;
}

/** What the Tuis app reads from the QR code. */
export function pairingUrl(server: string, code: string): string {
  return `tuis://pair?server=${encodeURIComponent(server)}&code=${code}`;
}

function formatCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

function secondsLeft(expiresAt: string): number {
  return Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 1000));
}

export function PairDeviceCard() {
  const [pairing, setPairing] = useState<PairingCode | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const start = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/pair/start", { method: "POST" });
      if (!response.ok) throw new Error();
      const next: PairingCode = await response.json();
      setPairing(next);
      setRemaining(secondsLeft(next.expiresAt));
      setQr(
        await QRCode.toDataURL(pairingUrl(window.location.origin, next.code), {
          margin: 1,
          width: 240,
        })
      );
    } catch {
      setError("Could not make a pairing code");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!pairing) return;
    const timer = setInterval(() => setRemaining(secondsLeft(pairing.expiresAt)), 1000);
    return () => clearInterval(timer);
  }, [pairing]);

  const expired = pairing !== null && remaining === 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Smartphone className="h-5 w-5" />
          Pair a device
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Connect the Tuis app on a phone or tablet. Scan the code with the app, or type the
          server address and the code. Each code works once, for 10 minutes. Paired devices show
          in the token list below, where you can remove them.
        </p>

        {pairing && qr && !expired ? (
          <div className="flex flex-col items-center gap-3" data-testid="pairing-code">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qr}
              alt="QR code for pairing"
              width={240}
              height={240}
              className="rounded-md bg-white p-2"
            />
            <p className="font-mono text-2xl tracking-widest">{formatCode(pairing.code)}</p>
            <p className="text-sm text-muted-foreground">
              Server: <span className="font-mono">{window.location.origin}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Expires in {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
            </p>
          </div>
        ) : (
          <Button onClick={start} disabled={isLoading}>
            {expired ? <RefreshCw className="h-4 w-4 mr-2" /> : <Smartphone className="h-4 w-4 mr-2" />}
            {expired ? "Make a new code" : "Show pairing code"}
          </Button>
        )}

        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
