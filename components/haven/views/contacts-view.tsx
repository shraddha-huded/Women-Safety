'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Contact, ContactErrors, ContactInput } from '@/lib/types';
import { useHaven, useHavenState } from '../haven-provider';
import { StatusPill } from '../primitives';

const EMPTY_DRAFT: ContactInput = { name: '', phone: '', relationship: '' };

function ContactForm({ editing, onDone }: { editing: Contact | null; onDone: () => void }) {
  const { store, actions } = useHaven();
  const [draft, setDraft] = useState<ContactInput>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<ContactErrors>({});
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(editing ? { name: editing.name, phone: editing.phone, relationship: editing.relationship } : EMPTY_DRAFT);
    setErrors({});
    if (editing) nameRef.current?.focus();
  }, [editing]);

  const update = (field: keyof ContactInput) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setDraft((d) => ({ ...d, [field]: event.target.value }));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const result = editing ? store.updateContact(editing.id, draft) : store.addContact(draft);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setDraft(EMPTY_DRAFT);
    setErrors({});
    actions.showToast(editing ? 'Contact updated.' : 'Trusted contact saved.');
    onDone();
  };

  return (
    <form className="form-grid" noValidate onSubmit={handleSubmit}>
      {errors.form && (
        <span className="field__error" role="alert">
          {errors.form}
        </span>
      )}
      <div className="field">
        <label className="field__label" htmlFor="contact-name">
          Name <span aria-hidden="true">*</span>
        </label>
        <input
          ref={nameRef}
          id="contact-name"
          name="name"
          className="input"
          type="text"
          maxLength={60}
          required
          autoComplete="name"
          placeholder="e.g. Maya Rao"
          value={draft.name}
          onChange={update('name')}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'contact-name-error' : undefined}
        />
        {errors.name && (
          <span id="contact-name-error" className="field__error">
            {errors.name}
          </span>
        )}
      </div>

      <div className="field">
        <label className="field__label" htmlFor="contact-phone">
          Phone number <span aria-hidden="true">*</span>
        </label>
        <input
          id="contact-phone"
          name="phone"
          className="input"
          type="tel"
          inputMode="tel"
          required
          autoComplete="tel"
          placeholder="e.g. +1 555 234 5678"
          value={draft.phone}
          onChange={update('phone')}
          aria-invalid={Boolean(errors.phone)}
          aria-describedby={errors.phone ? 'contact-phone-error' : undefined}
        />
        {errors.phone && (
          <span id="contact-phone-error" className="field__error">
            {errors.phone}
          </span>
        )}
      </div>

      <div className="field">
        <label className="field__label" htmlFor="contact-relationship">
          Relationship (optional)
        </label>
        <input
          id="contact-relationship"
          name="relationship"
          className="input"
          type="text"
          maxLength={40}
          placeholder="e.g. Sister, Roommate, Friend"
          value={draft.relationship}
          onChange={update('relationship')}
          aria-invalid={Boolean(errors.relationship)}
          aria-describedby={errors.relationship ? 'contact-relationship-error' : undefined}
        />
        {errors.relationship && (
          <span id="contact-relationship-error" className="field__error">
            {errors.relationship}
          </span>
        )}
      </div>

      <div className="btn-group">
        <button type="submit" className="btn btn--primary">
          {editing ? 'Save Changes' : 'Add Contact'}
        </button>
        {editing && (
          <button type="button" className="btn btn--secondary" onClick={onDone}>
            Cancel Edit
          </button>
        )}
      </div>
    </form>
  );
}

function ContactCard({ contact, onEdit, onRemove }: { contact: Contact; onEdit: () => void; onRemove: () => void }) {
  const { store } = useHaven();
  const label = `Include ${contact.name} in SOS alerts`;
  return (
    <li className={`contact-card ${contact.selected ? 'contact-card--selected' : ''}`}>
      <div className="contact-card__main">
        <label className="checkbox-target" title={label}>
          <input
            type="checkbox"
            checked={contact.selected}
            onChange={() => store.toggleContactSelected(contact.id)}
            aria-label={label}
          />
        </label>
        <div>
          <strong>{contact.name}</strong>
          {contact.relationship && (
            <>
              {' '}
              <span className="status-pill status-pill--neutral">{contact.relationship}</span>
            </>
          )}
          <div className="mono" style={{ marginTop: '0.2rem', fontSize: '0.9375rem' }}>
            {contact.phone}
          </div>
        </div>
      </div>
      <div className="btn-group">
        <button type="button" className="btn btn--secondary" onClick={onEdit}>
          Edit
        </button>
        <button type="button" className="btn btn--danger-outline" onClick={onRemove}>
          Remove
        </button>
      </div>
    </li>
  );
}

export function ContactsView() {
  const state = useHavenState();
  const { store, actions } = useHaven();
  const [editingId, setEditingId] = useState<string | null>(null);

  const editing = editingId ? (state.contacts.find((c) => c.id === editingId) ?? null) : null;
  const selectedCount = state.contacts.filter((c) => c.selected).length;

  const confirmRemove = (contact: Contact) =>
    actions.requestConfirm({
      title: 'Remove trusted contact?',
      body: (
        <>
          Remove <strong>{contact.name}</strong> ({contact.phone}) from your saved contacts?
        </>
      ),
      confirmLabel: 'Remove Contact',
      danger: true,
      onConfirm: () => {
        if (editingId === contact.id) setEditingId(null);
        store.removeContact(contact.id);
        actions.showToast('Contact removed.');
      }
    });

  return (
    <>
      <div className="page-header">
        <div className="page-header__row">
          <h1 className="page-title">Trusted Contacts</h1>
          <StatusPill tone={selectedCount > 0 ? 'safe' : 'warn'}>{selectedCount} selected for SOS</StatusPill>
        </div>
        <p className="page-subtitle">
          Choose the people you want ready when preparing an SOS alert or SMS message. Contacts are stored locally in
          this browser.
        </p>
      </div>

      <div className="grid-2">
        <section className="card" aria-labelledby="contact-form-title">
          <div className="card__header">
            <div>
              <h2 className="card__title" id="contact-form-title">
                {editing ? `Edit ${editing.name}` : 'Add a Trusted Contact'}
              </h2>
              <p className="card__meta">Include country code (for example, +1 or +91) if you plan to hand off to SMS.</p>
            </div>
          </div>
          <ContactForm editing={editing} onDone={() => setEditingId(null)} />
        </section>

        <section className="card" aria-labelledby="saved-contacts-title">
          <div className="card__header">
            <div>
              <h2 className="card__title" id="saved-contacts-title">
                Saved Contacts ({state.contacts.length})
              </h2>
              <p className="card__meta">Checked contacts are included in SOS message preparation and SMS shortcuts.</p>
            </div>
          </div>

          {state.contacts.length === 0 ? (
            <div className="empty-state">
              <h3>No trusted contacts yet</h3>
              <p>
                Add someone you trust so their number is ready during an SOS alert or safety check-in. Haven never
                preloads fake contacts.
              </p>
            </div>
          ) : (
            <ul className="contact-list">
              {state.contacts.map((contact) => (
                <ContactCard
                  key={contact.id}
                  contact={contact}
                  onEdit={() => setEditingId(contact.id)}
                  onRemove={() => confirmRemove(contact)}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
