import React, { useId, useRef, useState } from 'react';
import { AlertCircle, ArrowUpRight, CheckCircle2, Loader2, RotateCcw } from 'lucide-react';

export interface ContactFormValues {
  name: string;
  email: string;
  brief: string;
}

export type ContactField = keyof ContactFormValues;
export type ContactFieldErrors = Partial<Record<ContactField, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const BRIEF_MIN = 20;
const BRIEF_MAX = 2000;

export function validateContactField(field: ContactField, rawValue: string): string | undefined {
  const value = rawValue.trim();

  if (field === 'name') {
    if (!value) return 'Please enter your name.';
    if (value.length < 2) return 'Name must be at least 2 characters.';
    if (value.length > 80) return 'Name must be 80 characters or fewer.';
    return undefined;
  }

  if (field === 'email') {
    if (!value) return 'Please enter your email address.';
    if (value.length > 160 || !EMAIL_PATTERN.test(value)) {
      return 'Please enter a valid email address.';
    }
    return undefined;
  }

  if (!value) return 'Please share a brief overview of your project.';
  if (value.length < BRIEF_MIN) {
    return `Project brief must be at least ${BRIEF_MIN} characters (${BRIEF_MIN - value.length} more needed).`;
  }
  if (value.length > BRIEF_MAX) {
    return `Project brief must be ${BRIEF_MAX} characters or fewer.`;
  }
  return undefined;
}

export function validateContactForm(values: ContactFormValues): ContactFieldErrors {
  const errors: ContactFieldErrors = {};
  (['name', 'email', 'brief'] as ContactField[]).forEach((field) => {
    const err = validateContactField(field, values[field]);
    if (err) errors[field] = err;
  });
  return errors;
}

interface SubmittedReceipt {
  id: string;
  name: string;
  email: string;
  brief: string;
}

export function ContactForm({ fallbackEmail }: { fallbackEmail: string }) {
  const formId = useId();
  const [values, setValues] = useState<ContactFormValues>({ name: '', email: '', brief: '' });
  const [touched, setTouched] = useState<Partial<Record<ContactField, boolean>>>({});
  const [errors, setErrors] = useState<ContactFieldErrors>({});
  const [submittedAttempt, setSubmittedAttempt] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubmittedReceipt | null>(null);

  const nameRef = useRef<HTMLInputElement | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const briefRef = useRef<HTMLTextAreaElement | null>(null);

  const handleChange = (field: ContactField, nextValue: string) => {
    const nextValues = { ...values, [field]: nextValue };
    setValues(nextValues);
    if (serverError) setServerError(null);

    if (touched[field] || submittedAttempt) {
      const nextErr = validateContactField(field, nextValue);
      setErrors((prev) => {
        const copy = { ...prev };
        if (nextErr) copy[field] = nextErr;
        else delete copy[field];
        return copy;
      });
    }
  };

  const handleBlur = (field: ContactField) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateContactField(field, values[field]);
    setErrors((prev) => {
      const copy = { ...prev };
      if (err) copy[field] = err;
      else delete copy[field];
      return copy;
    });
  };

  const focusFirstError = (fieldErrors: ContactFieldErrors) => {
    if (fieldErrors.name) nameRef.current?.focus();
    else if (fieldErrors.email) emailRef.current?.focus();
    else if (fieldErrors.brief) briefRef.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmittedAttempt(true);
    setTouched({ name: true, email: true, brief: true });
    setServerError(null);

    const validationErrors = validateContactForm(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      focusFirstError(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: values.name.trim(),
          email: values.email.trim(),
          brief: values.brief.trim(),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        id?: string;
        error?: string;
        fieldErrors?: ContactFieldErrors;
      };

      if (!res.ok || !data.ok) {
        if (data.fieldErrors && Object.keys(data.fieldErrors).length > 0) {
          setErrors(data.fieldErrors);
          focusFirstError(data.fieldErrors);
        }
        setServerError(
          data.error || `Unable to submit right now. You can email ${fallbackEmail} directly.`
        );
        return;
      }

      setReceipt({
        id: data.id || 'confirmed',
        name: values.name.trim(),
        email: values.email.trim(),
        brief: values.brief.trim(),
      });
    } catch {
      setServerError(
        `Network error while sending your brief. Please try again or email ${fallbackEmail} directly.`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setValues({ name: '', email: '', brief: '' });
    setTouched({});
    setErrors({});
    setSubmittedAttempt(false);
    setServerError(null);
    setReceipt(null);
  };

  if (receipt) {
    return (
      <div
        className="rounded-xl border border-black/14 bg-white p-6 sm:p-8"
        role="status"
        aria-live="polite"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#ff5a1f]">
            <CheckCircle2 className="h-4 w-4" />
            <span>Brief Received</span>
          </div>
          <span className="text-[11px] uppercase tracking-[0.16em] text-[#6f6b65] tabular-nums">
            Ref · {receipt.id}
          </span>
        </div>

        <h3 className="mt-3 font-display text-2xl font-black uppercase tracking-tight text-[#0b0b0b]">
          Thanks, {receipt.name}.
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-[#6f6b65]">
          Your project brief has been logged. We&apos;ll review your scope and follow up at{' '}
          <span className="font-medium text-[#0b0b0b]">{receipt.email}</span> within 1–2 business days.
        </p>

        <div className="mt-5 rounded-lg border border-black/10 bg-[#f4f3f1] p-4">
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#6f6b65]">
            Submitted Brief
          </div>
          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[#0b0b0b]">
            {receipt.brief}
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg border border-black/15 bg-white px-4 text-xs font-semibold uppercase tracking-wider text-[#0b0b0b] transition-colors hover:border-[#0b0b0b]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Send Another Brief</span>
        </button>
      </div>
    );
  }

  const briefLength = values.brief.trim().length;
  const nameErrorId = `${formId}-name-error`;
  const emailErrorId = `${formId}-email-error`;
  const briefErrorId = `${formId}-brief-error`;
  const briefHintId = `${formId}-brief-hint`;

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-xl border border-black/14 bg-white p-6 sm:p-8"
      aria-label="Project inquiry form"
    >
      <div className="flex items-center justify-between gap-4 border-b border-black/10 pb-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6f6b65]">
            Start a Project
          </div>
          <h3 className="mt-1 font-display text-xl font-black uppercase tracking-tight text-[#0b0b0b]">
            Send a Project Brief
          </h3>
        </div>
        <span className="text-[11px] uppercase tracking-[0.16em] text-[#6f6b65]">
          Reply in 24–48h
        </span>
      </div>

      {serverError && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-lg border border-[#ff5a1f]/40 bg-[#ff5a1f]/8 px-4 py-3 text-xs leading-relaxed text-[#0b0b0b]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff5a1f]" />
          <span>{serverError}</span>
        </div>
      )}

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        {/* Name */}
        <div>
          <label
            htmlFor={`${formId}-name`}
            className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0b0b0b]"
          >
            Name <span className="text-[#ff5a1f]" aria-hidden="true">*</span>
          </label>
          <input
            ref={nameRef}
            id={`${formId}-name`}
            name="name"
            type="text"
            autoComplete="name"
            required
            maxLength={80}
            value={values.name}
            disabled={isSubmitting}
            onChange={(e) => handleChange('name', e.target.value)}
            onBlur={() => handleBlur('name')}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? nameErrorId : undefined}
            placeholder="Alex Morgan"
            className={`mt-2 w-full rounded-lg border bg-[#f4f3f1] px-3.5 py-2.5 text-sm text-[#0b0b0b] placeholder:text-[#6f6b65]/65 transition-colors focus:bg-white focus:outline-none ${
              errors.name
                ? 'border-[#ff5a1f] focus:border-[#ff5a1f]'
                : 'border-black/15 focus:border-[#0b0b0b]'
            }`}
          />
          {errors.name && (
            <p id={nameErrorId} role="alert" className="mt-1.5 text-xs font-medium text-[#d9410a]">
              {errors.name}
            </p>
          )}
        </div>

        {/* Email */}
        <div>
          <label
            htmlFor={`${formId}-email`}
            className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0b0b0b]"
          >
            Email <span className="text-[#ff5a1f]" aria-hidden="true">*</span>
          </label>
          <input
            ref={emailRef}
            id={`${formId}-email`}
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={160}
            value={values.email}
            disabled={isSubmitting}
            onChange={(e) => handleChange('email', e.target.value)}
            onBlur={() => handleBlur('email')}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? emailErrorId : undefined}
            placeholder="alex@studio.com"
            className={`mt-2 w-full rounded-lg border bg-[#f4f3f1] px-3.5 py-2.5 text-sm text-[#0b0b0b] placeholder:text-[#6f6b65]/65 transition-colors focus:bg-white focus:outline-none ${
              errors.email
                ? 'border-[#ff5a1f] focus:border-[#ff5a1f]'
                : 'border-black/15 focus:border-[#0b0b0b]'
            }`}
          />
          {errors.email && (
            <p id={emailErrorId} role="alert" className="mt-1.5 text-xs font-medium text-[#d9410a]">
              {errors.email}
            </p>
          )}
        </div>
      </div>

      {/* Project Brief */}
      <div className="mt-5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={`${formId}-brief`}
            className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0b0b0b]"
          >
            Project Brief <span className="text-[#ff5a1f]" aria-hidden="true">*</span>
          </label>
          <span
            id={briefHintId}
            className={`text-[11px] tabular-nums ${
              briefLength > 0 && briefLength < BRIEF_MIN ? 'text-[#d9410a]' : 'text-[#6f6b65]'
            }`}
          >
            {briefLength}/{BRIEF_MAX}
          </span>
        </div>
        <textarea
          ref={briefRef}
          id={`${formId}-brief`}
          name="brief"
          rows={4}
          required
          maxLength={BRIEF_MAX}
          value={values.brief}
          disabled={isSubmitting}
          onChange={(e) => handleChange('brief', e.target.value)}
          onBlur={() => handleBlur('brief')}
          aria-invalid={Boolean(errors.brief)}
          aria-describedby={errors.brief ? `${briefErrorId} ${briefHintId}` : briefHintId}
          placeholder="Tell us about your WordPress build, timeline, goals, or key integrations..."
          className={`mt-2 w-full resize-y rounded-lg border bg-[#f4f3f1] px-3.5 py-2.5 text-sm leading-relaxed text-[#0b0b0b] placeholder:text-[#6f6b65]/65 transition-colors focus:bg-white focus:outline-none ${
            errors.brief
              ? 'border-[#ff5a1f] focus:border-[#ff5a1f]'
              : 'border-black/15 focus:border-[#0b0b0b]'
          }`}
        />
        {errors.brief ? (
          <p id={briefErrorId} role="alert" className="mt-1.5 text-xs font-medium text-[#d9410a]">
            {errors.brief}
          </p>
        ) : (
          <p className="mt-1.5 text-[11px] text-[#6f6b65]">
            Minimum {BRIEF_MIN} characters — scope, timeline, or target launch window.
          </p>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <span className="text-[11px] uppercase tracking-[0.16em] text-[#6f6b65]">
          Required fields marked <span className="text-[#ff5a1f]">*</span>
        </span>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#0b0b0b] px-6 text-xs font-bold uppercase tracking-wider text-[#e9e6e1] transition-colors hover:bg-[#ff5a1f] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Sending Brief...</span>
            </>
          ) : (
            <>
              <span>Send Project Brief</span>
              <ArrowUpRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    </form>
  );
}
