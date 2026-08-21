"use client";

import { ChangeEvent, DragEvent, FormEvent, useEffect, useRef, useState } from "react";
import { AllowedEmailsPanel } from "@/components/AllowedEmailsPanel";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Download, Plus, Trash2 } from "lucide-react";

type Receipt = {
  id: string;
  image_path: string;
  merchant_name: string | null;
  receipt_date: string | null;
  total_amount: number | string | null;
  created_at: string;
};

type ReceiptDraft = {
  merchant_name: string;
  receipt_date: string;
  total_amount: string;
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
  const [email, setEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authState, setAuthState] = useState<AuthState>("checking");
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<ReceiptDraft | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Receipt | null>(null);
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const uploadDialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const dialog = uploadDialogRef.current;

    if (!dialog) {
      return;
    }

    if (isUploadDialogOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isUploadDialogOpen && dialog.open) {
      dialog.close();
    }
  }, [isUploadDialogOpen]);

  useEffect(() => {
    const dialog = deleteDialogRef.current;

    if (!dialog) {
      return;
    }

    if (pendingDelete && !dialog.open) {
      dialog.showModal();
    } else if (!pendingDelete && dialog.open) {
      dialog.close();
    }
  }, [pendingDelete]);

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
      try {
        const response = await fetch("/api/auth/me");

        if (response.status === 401) {
          setAuthState("signed-out");
          return;
        }

        const body = (await response.json()) as {
          user?: { email?: string; isAdmin?: boolean };
          error?: string;
        };

        if (!response.ok || !body.user) {
          throw new Error(body.error ?? "Could not verify your session.");
        }

        setEmail(body.user.email ?? null);
        setIsAdmin(body.user.isAdmin ?? false);
        setAuthState("signed-in");
      } catch (caughtError) {
        setError(
          caughtError instanceof Error ? caughtError.message : String(caughtError),
        );
        setAuthState("signed-out");
      }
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
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      setIsUploadDialogOpen(false);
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

  function openUploadDialog() {
    setError(null);
    setIsUploadDialogOpen(true);
  }

  function closeUploadDialog() {
    if (isUploading) {
      return;
    }

    setIsUploadDialogOpen(false);
    setFile(null);
    setIsDragging(false);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function beginEditing(receipt: Receipt) {
    setEditingId(receipt.id);
    setEditDraft({
      merchant_name: receipt.merchant_name ?? "",
      receipt_date: receipt.receipt_date ?? "",
      total_amount:
        receipt.total_amount === null ? "" : String(receipt.total_amount),
    });
    setEditError(null);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditDraft(null);
    setEditError(null);
  }

  async function saveReceipt(receiptId: string) {
    if (!editDraft) {
      return;
    }

    const parsedAmount =
      editDraft.total_amount.trim() === ""
        ? null
        : Number(editDraft.total_amount);

    if (parsedAmount !== null && !Number.isFinite(parsedAmount)) {
      setEditError("Enter a valid total amount.");
      return;
    }

    setIsSaving(true);
    setEditError(null);

    try {
      const response = await fetch(`/api/receipts/${receiptId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          merchant_name: editDraft.merchant_name,
          receipt_date: editDraft.receipt_date || null,
          total_amount: parsedAmount,
        }),
      });
      const body = (await response.json()) as {
        receipt?: Receipt;
        error?: string;
      };

      if (response.status === 401) {
        setAuthState("signed-out");
        return;
      }

      if (!response.ok || !body.receipt) {
        throw new Error(body.error ?? "Could not update the receipt.");
      }

      setReceipts((current) =>
        current.map((receipt) =>
          receipt.id === receiptId ? body.receipt! : receipt,
        ),
      );
      setEditingId(null);
      setEditDraft(null);
    } catch (caughtError) {
      setEditError(
        caughtError instanceof Error ? caughtError.message : String(caughtError),
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function confirmDeleteReceipt() {
    const receipt = pendingDelete;
    setPendingDelete(null);

    if (!receipt) {
      return;
    }

    setDeletingId(receipt.id);
    setEditError(null);

    try {
      const response = await fetch(`/api/receipts/${receipt.id}`, {
        method: "DELETE",
      });
      const body = (await response.json()) as { error?: string };

      if (response.status === 401) {
        setAuthState("signed-out");
        return;
      }

      if (!response.ok) {
        throw new Error(body.error ?? "Could not delete the receipt.");
      }

      setReceipts((current) =>
        current.filter((currentReceipt) => currentReceipt.id !== receipt.id),
      );
    } catch (caughtError) {
      setEditError(
        caughtError instanceof Error ? caughtError.message : String(caughtError),
      );
    } finally {
      setDeletingId(null);
    }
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
        <section className="panel table-panel" aria-label="Saved receipts">
          <div className="table-heading">
            <h2>Saved receipts</h2>
            <div className="table-heading-actions">
              <button
                className="primary-button icon-button"
                type="button"
                onClick={openUploadDialog}
                aria-label="Add a receipt"
                title="Add a receipt"
              >
                <Plus aria-hidden="true" size={18} />
              </button>
              <button
                className="secondary-button"
                type="button"
                onClick={loadReceipts}
              >
                Refresh
              </button>
            </div>
          </div>

          {error && !isUploadDialogOpen ? (
            <p className="form-error table-feedback" role="alert">
              {error}
            </p>
          ) : null}

          {editError ? (
            <p className="form-error table-feedback" role="alert">
              {editError}
            </p>
          ) : null}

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
                      <th className="col-amount" scope="col">
                        <span className="visually-hidden">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {receipts.map((receipt) => {
                      const isEditing =
                        editingId === receipt.id && editDraft !== null;

                      return (
                        <tr key={receipt.id}>
                          <td>
                            {isEditing ? (
                              <input
                                className="receipt-edit-input"
                                type="text"
                                aria-label="Merchant name"
                                value={editDraft.merchant_name}
                                disabled={isSaving}
                                onChange={(event) =>
                                  setEditDraft({
                                    ...editDraft,
                                    merchant_name: event.target.value,
                                  })
                                }
                              />
                            ) : (
                              receipt.merchant_name ?? "Unknown merchant"
                            )}
                          </td>
                          <td className="num cell-muted">
                            {isEditing ? (
                              <input
                                className="receipt-edit-input num"
                                type="date"
                                aria-label="Receipt date"
                                value={editDraft.receipt_date}
                                disabled={isSaving}
                                onChange={(event) =>
                                  setEditDraft({
                                    ...editDraft,
                                    receipt_date: event.target.value,
                                  })
                                }
                              />
                            ) : (
                              receipt.receipt_date ?? "—"
                            )}
                          </td>
                          <td className="num col-amount">
                            {isEditing ? (
                              <input
                                className="receipt-edit-input receipt-amount-input num"
                                type="number"
                                aria-label="Total amount"
                                min="0"
                                max="9999999999.99"
                                step="0.01"
                                value={editDraft.total_amount}
                                disabled={isSaving}
                                onChange={(event) =>
                                  setEditDraft({
                                    ...editDraft,
                                    total_amount: event.target.value,
                                  })
                                }
                              />
                            ) : receipt.total_amount === null ? (
                              "—"
                            ) : (
                              currency.format(Number(receipt.total_amount))
                            )}
                          </td>
                          <td className="num col-amount cell-muted">
                            {new Date(receipt.created_at).toLocaleDateString(
                              "en-CA",
                            )}
                          </td>
                          <td className="col-amount">
                            {isEditing ? (
                              <div className="row-actions">
                                <button
                                  className="primary-button compact-button"
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => void saveReceipt(receipt.id)}
                                >
                                  {isSaving ? "Saving..." : "Save"}
                                </button>
                                <button
                                  className="secondary-button compact-button"
                                  type="button"
                                  disabled={isSaving}
                                  onClick={cancelEditing}
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="row-actions">
                                <button
                                  className="secondary-button compact-button"
                                  type="button"
                                  disabled={editingId !== null || deletingId !== null}
                                  onClick={() => beginEditing(receipt)}
                                >
                                  Edit
                                </button>
                                <button
                                  className="secondary-button compact-button icon-button download-button"
                                  type="button"
                                  disabled={editingId !== null || deletingId !== null}
                                  onClick={() =>
                                    window.location.assign(
                                      `/api/receipts/${receipt.id}/download`,
                                    )
                                  }
                                  aria-label="Download receipt image"
                                  title="Download receipt image"
                                >
                                  <Download aria-hidden="true" size={16} />
                                </button>
                                <button
                                  className="danger-button compact-button icon-button"
                                  type="button"
                                  disabled={editingId !== null || deletingId !== null}
                                  onClick={() => {
                                    setEditError(null);
                                    setPendingDelete(receipt);
                                  }}
                                  aria-label={
                                    deletingId === receipt.id
                                      ? "Deleting receipt"
                                      : "Delete receipt"
                                  }
                                  title="Delete receipt"
                                >
                                  <Trash2 aria-hidden="true" size={16} />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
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

      <dialog
        className="modal"
        ref={uploadDialogRef}
        aria-labelledby="upload-receipt-title"
        onClose={closeUploadDialog}
        onCancel={(event) => {
          if (isUploading) {
            event.preventDefault();
          }
        }}
        onClick={(event) => {
          if (event.target === uploadDialogRef.current) {
            closeUploadDialog();
          }
        }}
      >
        <form
          className="modal-card upload-panel upload-modal-card"
          onSubmit={handleUpload}
          onClick={(event) => event.stopPropagation()}
        >
          <div>
            <h3 id="upload-receipt-title">Add a receipt</h3>
            <p className="modal-copy">
              Upload a receipt and Claude will extract the merchant, date, and total.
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
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                disabled={isUploading}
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
          <div className="modal-actions">
            <button
              className="secondary-button"
              type="button"
              disabled={isUploading}
              onClick={closeUploadDialog}
            >
              Cancel
            </button>
            <button className="primary-button" type="submit" disabled={isUploading}>
              {isUploading ? "Extracting..." : "Extract receipt"}
            </button>
          </div>
        </form>
      </dialog>

      <dialog
        className="modal"
        ref={deleteDialogRef}
        aria-labelledby="delete-receipt-title"
        aria-describedby="delete-receipt-description"
        onClose={() => setPendingDelete(null)}
        onClick={(event) => {
          if (event.target === deleteDialogRef.current) {
            setPendingDelete(null);
          }
        }}
      >
        <div className="modal-card" onClick={(event) => event.stopPropagation()}>
          <div>
            <h3 id="delete-receipt-title">Delete receipt?</h3>
            <p className="modal-copy" id="delete-receipt-description">
              This permanently removes the receipt record and its uploaded file. This action
              cannot be undone.
            </p>
          </div>
          <div className="delete-receipt-summary">
            <strong>{pendingDelete?.merchant_name ?? "Unknown merchant"}</strong>
            <span className="num">
              {pendingDelete?.receipt_date ?? "No date"}
              {pendingDelete?.total_amount === null || pendingDelete?.total_amount === undefined
                ? " · No total"
                : ` · ${currency.format(Number(pendingDelete.total_amount))}`}
            </span>
          </div>
          <div className="modal-actions">
            <button
              className="secondary-button"
              type="button"
              autoFocus
              onClick={() => setPendingDelete(null)}
            >
              Cancel
            </button>
            <button
              className="danger-button"
              type="button"
              onClick={() => void confirmDeleteReceipt()}
            >
              Delete receipt
            </button>
          </div>
        </div>
      </dialog>
    </main>
  );
}
