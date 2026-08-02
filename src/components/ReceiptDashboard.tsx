"use client";

import { ChangeEvent, DragEvent, FormEvent, useEffect, useState } from "react";
import { AllowedEmailsPanel } from "@/components/AllowedEmailsPanel";
import { ThemeToggle } from "@/components/ThemeToggle";

type Receipt = {
  id: string;
  image_path: string;
  merchant_name: string | null;
  receipt_date: string | null;
  total_amount: number | string | null;
  created_at: string;
};

type AuthState = "checking" | "signed-out" | "signed-in";

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

function sumTotals(receipts: Receipt[]): number {
  return receipts.reduce(
    (sum, receipt) => sum + Number(receipt.total_amount ?? 0),
    0,
  );
}

export function ReceiptDashboard() {
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authState, setAuthState] = useState<AuthState>("checking");
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);

  async function loadReceipts() {
    setError(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/receipts");
      const body = (await response.json()) as {
        receipts?: Receipt[];
        error?: string;
      };

      if (response.status === 401) {
        setAuthState("signed-out");
        return;
      }

      if (!response.ok) {
        throw new Error(body.error ?? "Could not load receipts.");
      }

      setAuthState("signed-in");
      setReceipts(body.receipts ?? []);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : String(caughtError),
      );
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    async function loadUser() {
      const response = await fetch("/api/auth/me");

      if (!response.ok) return;

      const body = (await response.json()) as {
        user?: { email?: string; isAdmin?: boolean };
      };
      setEmail(body.user?.email ?? null);
      setIsAdmin(body.user?.isAdmin ?? false);
    }

    void loadReceipts();
    void loadUser();
  }, []);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    setFile(event.dataTransfer.files?.[0] ?? null);
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setStatus(null);

    if (!file) {
      setError("Choose a receipt file first.");
      return;
    }

    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append("receipt", file);

      const response = await fetch("/api/receipts", {
        method: "POST",
        body: formData,
      });
      const body = (await response.json()) as { error?: string };

      if (response.status === 401) {
        setAuthState("signed-out");
        return;
      }

      if (!response.ok) {
        throw new Error(body.error ?? "Upload failed.");
      }

      setFile(null);
      setStatus("Receipt extracted and saved.");
      await loadReceipts();
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : String(caughtError),
      );
    } finally {
      setIsUploading(false);
    }
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthState("signed-out");
    setReceipts([]);
    setEmail(null);
    setIsAdmin(false);
  }

  if (authState === "checking") {
    return (
      <main className="shell">
        <p className="meta">Checking session</p>
      </main>
    );
  }

  if (authState === "signed-out") {
    return (
      <main className="auth-shell">
        <section className="auth-card">
          <header className="auth-head">
            <span className="brand-lockup">
              <span className="brand-mark" aria-hidden="true" />
              Medical Expense
            </span>
            <ThemeToggle />
          </header>
          <hr className="rule" />
          <div className="auth-body">
            <div>
              {/* <h1>Session ended</h1> */}
              <p className="auth-copy">Sign in to view your ledger.</p>
            </div>
            <a className="primary-button" href="/login">
              Sign in
            </a>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div>
          <p className="meta">Medical expense · Receipt ledger</p>
          <h1>Receipts</h1>
          {email ? (
            <p className="meta">
              {email}
              {isAdmin ? <span className="tag">admin</span> : null}
            </p>
          ) : null}
        </div>
        <div className="topbar-actions">
          <ThemeToggle />
          <button className="secondary-button" type="button" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>

      <div className="workspace">
        <form className="panel upload-panel" onSubmit={handleUpload}>
          <div>
            <h2>Add a receipt</h2>
            <p className="panel-copy">
              Claude reads the merchant, date, and total from the file you
              upload.
            </p>
          </div>

          <div className="dropzone-group">
            <label
              className="dropzone"
              data-dragging={isDragging}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
            >
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFileChange}
              />
              <p className="dropzone-headline">
                {file ? "Ready to extract" : "Drop a receipt here"}
              </p>
              {file ? (
                <p className="dropzone-file">{file.name}</p>
              ) : (
                <p className="panel-copy">or click to browse</p>
              )}
            </label>
            <p className="meta">JPEG · PNG · WebP · PDF · 10 MB max</p>
          </div>

          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          {status ? (
            <p className="form-status" role="status">
              {status}
            </p>
          ) : null}

          <button
            className="primary-button"
            type="submit"
            disabled={isUploading}
          >
            {isUploading ? "Extracting..." : "Extract receipt"}
          </button>
        </form>

        <section className="panel table-panel" aria-label="Saved receipts">
          <div className="table-heading">
            <h2>Saved receipts</h2>
            <button
              className="secondary-button"
              type="button"
              onClick={loadReceipts}
            >
              Refresh
            </button>
          </div>

          {isLoading ? (
            <>
              <p className="table-loading">Loading receipts</p>
              <div className="skeleton-row" style={{ width: "68%" }} />
              <div className="skeleton-row" style={{ width: "84%" }} />
              <div className="skeleton-row" style={{ width: "52%" }} />
            </>
          ) : receipts.length === 0 ? (
            <p className="table-empty">
              No receipts yet. Upload your first one and it will appear here.
            </p>
          ) : (
            <>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Merchant</th>
                      <th scope="col">Date</th>
                      <th className="col-amount" scope="col">
                        Total
                      </th>
                      <th className="col-amount" scope="col">
                        Saved
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {receipts.map((receipt) => (
                      <tr key={receipt.id}>
                        <td>{receipt.merchant_name ?? "Unknown merchant"}</td>
                        <td className="num cell-muted">
                          {receipt.receipt_date ?? "—"}
                        </td>
                        <td className="num col-amount">
                          {receipt.total_amount === null
                            ? "—"
                            : currency.format(Number(receipt.total_amount))}
                        </td>
                        <td className="num col-amount cell-muted">
                          {new Date(receipt.created_at).toLocaleDateString(
                            "en-CA",
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="table-totals">
                <p>
                  <span>Receipts</span>
                  <strong className="num">{receipts.length}</strong>
                </p>
                <p>
                  <span>Total</span>
                  <strong className="num">
                    {currency.format(sumTotals(receipts))}
                  </strong>
                </p>
              </div>
            </>
          )}
        </section>

        {isAdmin ? <AllowedEmailsPanel adminEmail={email} /> : null}
      </div>
    </main>
  );
}
