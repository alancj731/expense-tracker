"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

type AllowedEmail = {
  id: string;
  email: string;
  created_at: string;
};

export function AllowedEmailsPanel({ adminEmail }: { adminEmail: string | null }) {
  const [emails, setEmails] = useState<AllowedEmail[]>([]);
  const [newEmail, setNewEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<AllowedEmail | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // showModal() gives us the focus trap, Escape handling, and inertness of the
  // native dialog while the markup stays ours to style.
  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (confirming && !dialog.open) {
      dialog.showModal();
    } else if (!confirming && dialog.open) {
      dialog.close();
    }
  }, [confirming]);

  async function loadEmails() {
    setIsLoading(true);

    try {
      const response = await fetch("/api/allowed-emails");
      const body = (await response.json()) as { emails?: AllowedEmail[]; error?: string };

      if (!response.ok) {
        throw new Error(body.error ?? "Could not load the allow list.");
      }

      setEmails(body.emails ?? []);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : String(caughtError));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadEmails();
  }, []);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setStatus(null);
    setIsAdding(true);

    try {
      const response = await fetch("/api/allowed-emails", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: newEmail }),
      });
      const body = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(body.error ?? "Could not add that email.");
      }

      setStatus(`${newEmail.trim().toLowerCase()} can now sign up.`);
      setNewEmail("");
      await loadEmails();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : String(caughtError));
    } finally {
      setIsAdding(false);
    }
  }

  async function confirmRemoval() {
    const entry = confirming;
    setConfirming(null);

    if (entry) {
      await removeEntry(entry);
    }
  }

  async function removeEntry(entry: AllowedEmail) {
    setError(null);
    setStatus(null);
    setPendingId(entry.id);

    try {
      const response = await fetch(`/api/allowed-emails/${entry.id}`, { method: "DELETE" });
      const body = (await response.json()) as { deletedAccount?: boolean; error?: string };

      if (!response.ok) {
        throw new Error(body.error ?? "Could not remove that email.");
      }

      setStatus(
        body.deletedAccount
          ? `${entry.email}, its account, and its receipts were deleted.`
          : `${entry.email} can no longer sign up.`,
      );
      await loadEmails();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : String(caughtError));
    } finally {
      setPendingId(null);
    }
  }

  return (
    <section className="panel table-panel admin-panel" aria-label="Allowed emails">
      <div className="table-heading">
        <h2>Allowed emails</h2>
        <button className="secondary-button" type="button" onClick={loadEmails}>
          Refresh
        </button>
      </div>
      <p className="panel-copy">
        Only these addresses can create an account. Removing one also deletes the account it
        created and all of that account&apos;s receipts, if there is one.
      </p>

      <form className="inline-form" onSubmit={handleAdd}>
        <label className="inline-field">
          <span className="meta">Add email</span>
          <input
            type="email"
            value={newEmail}
            onChange={(event) => setNewEmail(event.target.value)}
            placeholder="person@example.com"
            required
          />
        </label>
        <button className="primary-button" type="submit" disabled={isAdding}>
          {isAdding ? "Adding..." : "Add"}
        </button>
      </form>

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

      {isLoading ? (
        <p className="table-loading">Loading allow list</p>
      ) : emails.length === 0 ? (
        <p className="table-empty">No addresses yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Email</th>
                <th scope="col">Added</th>
                <th className="col-amount" scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {emails.map((entry) => {
                const isAdmin = adminEmail !== null && entry.email === adminEmail;

                return (
                  <tr key={entry.id}>
                    <td>
                      {entry.email}
                      {isAdmin ? <span className="tag">admin</span> : null}
                    </td>
                    <td className="num cell-muted">
                      {new Date(entry.created_at).toLocaleDateString("en-CA")}
                    </td>
                    <td className="col-amount">
                      <button
                        className="secondary-button"
                        type="button"
                        disabled={isAdmin || pendingId === entry.id}
                        onClick={() => setConfirming(entry)}
                      >
                        {pendingId === entry.id ? "Removing..." : "Remove"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <dialog
        className="modal"
        ref={dialogRef}
        aria-labelledby="remove-email-title"
        onClose={() => setConfirming(null)}
        onClick={(event) => {
          // The dialog element itself is the backdrop; the card stops its own
          // clicks from bubbling up here.
          if (event.target === dialogRef.current) {
            setConfirming(null);
          }
        }}
      >
        <div className="modal-card" onClick={(event) => event.stopPropagation()}>
          <h3 id="remove-email-title">Remove this address?</h3>
          <p className="modal-copy">
            <strong>{confirming?.email}</strong> will no longer be able to sign up. If an account
            already exists for it, that account, its receipts, and its uploaded files are
            permanently deleted.
          </p>
          <div className="modal-actions">
            <button
              className="secondary-button"
              type="button"
              autoFocus
              onClick={() => setConfirming(null)}
            >
              Cancel
            </button>
            <button className="danger-button" type="button" onClick={confirmRemoval}>
              Remove
            </button>
          </div>
        </div>
      </dialog>
    </section>
  );
}
