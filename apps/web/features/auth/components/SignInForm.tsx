'use client';

/**
 * The sign-in form.
 *
 * Validated with the same Zod schema the route handler uses — §5.1: "The same
 * Zod schema validates the form, the route handler, and the domain object. One
 * definition, three enforcement points."
 *
 * Client validation here is purely an ergonomic shortcut. The server validates
 * independently and does not trust anything below.
 *
 * ## Why this file is longer than a sign-in form looks like it should be
 *
 * Almost all of it is failure. The happy path is nine lines. What the rest
 * handles is the set of ways this screen can refuse someone who is entitled to
 * get in — a stale CSRF cookie, an unconfirmed address, a provider throttle, a
 * 500 — each of which used to render as a sentence with no action attached to
 * it. §5.12 requires "every mutation has a defined failure state", and on the
 * front door of a twenty-year record a failure state that the operator cannot
 * act on is the same as a locked door.
 */

import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { emailSchema, signInRequestSchema } from '@naitikos/api';
import { AUTH_STRATEGIES, STRATEGY_REGISTRY, enabledStrategies } from '@naitikos/core';
import { Button, IconButton, Stack, Text, TextField } from '@naitikos/design-system';

import { signIn, type AuthClientError } from '../services/authClient';

export type SignInFormProps = {
  /** Validated destination from `?next=`, or the default. */
  readonly redirectTo: string;
};

/**
 * A form-level failure, with whatever the operator can do about it.
 *
 * Modelled as data rather than a bare string because the *action* is the part
 * that was missing. "Request rejected." with no reload button is a dead end;
 * the same sentence with a reload button is a two-second fix.
 */
type FormFailure = {
  readonly message: string;
  /** Present on a 500 — the only handle the operator has on the server log. */
  readonly traceId?: string;
  /** A stale-token failure: reloading re-issues the CSRF cookie. */
  readonly canReload?: boolean;
};

/**
 * Map a server failure onto something the operator can read and act on.
 *
 * Branching on `code`, never on `message` — the wire contract says codes are
 * stable and messages are not (`packages/api/src/errors/http.ts`).
 */
function toFailure(error: AuthClientError): FormFailure {
  /*
   * 429, from either our own limiter or the provider's. Both now arrive with a
   * `Retry-After`; until the provider throttle was correctly typed as a 429
   * this branch could not fire at all, so a throttled operator saw a permission
   * error instead of a wait.
   */
  if (error.retryAfterSeconds !== undefined) {
    const minutes = Math.ceil(error.retryAfterSeconds / 60);
    return {
      message: `Too many attempts. Try again in ${String(minutes)} minute${minutes === 1 ? '' : 's'}.`,
    };
  }

  // A stale double-submit cookie. Common and benign — a tab left open
  // overnight, cleared cookies, Safari's ITP expiring them at seven days.
  if (error.code.startsWith('csrf_')) {
    return { message: error.message, canReload: true };
  }

  /*
   * A genuine bug. The message is deliberately contentless (§5.14 keeps stack
   * traces and provider strings out of response bodies), which makes the trace
   * id the entire affordance — it is what turns "something went wrong" into a
   * line in the log. It was being dropped before it reached here.
   */
  if (error.status >= 500) {
    return {
      message: 'Something went wrong on our side. Nothing is wrong with your account.',
      ...(error.traceId === undefined ? {} : { traceId: error.traceId }),
    };
  }

  /*
   * Everything else — wrong credentials, an unconfirmed address, an account
   * that is not on the allowlist — uses the server's sentence verbatim. Those
   * are written to be non-enumerating (§5.4: every credential failure returns
   * the same message, so the form is not an account-existence oracle), and
   * rewriting them here would put that property in two places.
   */
  return { message: error.message };
}

/** The email issues worth showing. Empty is not an error until submit. */
function emailIssue(value: string): string | undefined {
  const result = emailSchema.safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
}

export function SignInForm({ redirectTo }: SignInFormProps): ReactNode {
  const router = useRouter();
  const emailId = useId();
  const passwordId = useId();
  const errorId = useId();

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [failure, setFailure] = useState<FormFailure | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  /*
   * Derived, not stored.
   *
   * The field components own the *timing* — they hold `touched` and refuse to
   * render a message until the field has been blurred (§8.10). That leaves the
   * form free to compute the verdict on every render, which is the simple
   * thing to write and is no longer the hostile thing to do.
   *
   * An empty field is not wrong until the form is submitted; a field someone
   * has not reached yet should not be scolded for being empty.
   */
  const emailError = email === '' && !submitted ? undefined : emailIssue(email);
  const passwordError = password === '' && submitted ? 'Enter your password.' : undefined;

  /*
   * `revealError` is only ever passed as `true`.
   *
   * Passing `false` would *disable* the blur gate rather than defer to it —
   * the field reads `revealError ?? touched`, so a defined value wins. Before
   * submit the prop must be absent, which is what the conditional spread does.
   */
  const reveal = submitted ? { revealError: true as const } : {};

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSubmitted(true);
    setFailure(null);

    const parsed = signInRequestSchema.safeParse({ email, password, redirectTo });

    if (!parsed.success) {
      // A `redirectTo` failure is not the user's doing — they did not type it.
      // Reported as a form error rather than against a field they cannot see.
      if (parsed.error.issues.some((issue) => issue.path[0] === 'redirectTo')) {
        setFailure({ message: 'That sign-in link is not valid.' });
      }

      /*
       * Move focus to the first field that is actually wrong.
       *
       * §8.13 is explicit that keyboard operability is not optional, and a
       * message rendered under a field that nobody's focus or screen reader is
       * near is a message that was not delivered. `emailError` is evaluated
       * from the current render, which is correct: `setSubmitted` has not
       * committed yet, but the email verdict does not depend on it unless the
       * field is empty — and an empty field fails either way.
       */
      if (emailIssue(email) !== undefined) emailRef.current?.focus();
      else passwordRef.current?.focus();
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await signIn(parsed.data);

      if (!result.ok) {
        setFailure(toFailure(result.error));

        /*
         * The password is cleared only when the password is the thing in
         * question.
         *
         * It used to be cleared on *every* failure, including a stale CSRF
         * token and a 500 — so an operator who hit a problem they could do
         * nothing about was made to retype a long password before they could
         * retry the thing that had not actually rejected their credentials.
         * A 401 is the one case where the field genuinely holds a wrong value.
         */
        if (result.error.status === 401) {
          setPassword('');
          passwordRef.current?.focus();
        }

        setIsSubmitting(false);
        return;
      }

      /**
       * `refresh()` before navigating.
       *
       * The Router Cache holds the signed-out render of the destination. Going
       * straight to `replace()` shows that stale output until the next
       * revalidation, which looks like a failed sign-in.
       */
      router.refresh();
      router.replace(result.redirectTo);

      /*
       * Deliberately no reset here, and no `finally`.
       *
       * `replace()` returns as soon as the navigation is *started*. Resetting
       * in a `finally` un-disabled the button and put "Sign in" back on it
       * while the user was still looking at this page and `/today` was doing
       * three database reads — which reads as a failed attempt and invites a
       * second submit against a session that already exists. The button stays
       * disabled until this component unmounts, which is the moment the
       * navigation actually completes.
       */
    } catch {
      // A thrown fetch means the network failed, not that credentials were
      // wrong. Saying "invalid credentials" here would send the user hunting
      // for a password problem that does not exist.
      setFailure({
        message: 'Could not reach the server. Check your connection and try again.',
      });
      setIsSubmitting(false);
    }
  }

  /*
   * §5.4's divergence, read from the registry rather than hardcoded.
   *
   * `strategies.ts`: "The UI renders this list. It never hardcodes a button, so
   * enabling magic link is a one-line change in the registry above and the form
   * follows." This form used to hardcode it and never call `enabledStrategies()`
   * at all, which made that sentence false.
   */
  const passwordEnabled = enabledStrategies().some((strategy) => strategy.id === 'password');
  const pending = AUTH_STRATEGIES.map((id) => STRATEGY_REGISTRY[id]).filter(
    (strategy) => !strategy.enabled && strategy.preferred,
  );

  if (!passwordEnabled) {
    /*
     * Unreachable today and written anyway. The registry is a value someone can
     * edit, and the alternative to this branch is a page with a heading and no
     * way in — which is how a disabled strategy turns into a lockout.
     */
    return (
      <div role="alert">
        <Text role="body" tone="critical">
          No sign-in method is currently enabled.
        </Text>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate>
      <Stack gap="5">
        {failure !== null && (
          /*
           * The ARIA `role` sits on the wrapper because `Text`'s own `role` prop
           * is the *typography* role — two meanings of the same word, and the
           * component owns the visual one.
           *
           * `alert` announces without moving focus. Rendered as a banner rather
           * than an `ErrorState`: that component owns a whole empty region, and
           * this is one line inside a form the user should stay in.
           *
           * The icon carries the same meaning as the colour, because §8.13
           * forbids information by colour alone.
           */
          <div role="alert" id={errorId} className="auth-alert">
            <Stack gap="2">
              <Text role="body-sm" tone="critical">
                {failure.message}
              </Text>

              {failure.traceId !== undefined && (
                <Text role="mono" tone="tertiary" as="span">
                  {failure.traceId}
                </Text>
              )}

              {failure.canReload === true && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  iconStart="action.refresh"
                  onClick={() => {
                    // A full reload, not `router.refresh()`: the point is to be
                    // issued a new CSRF cookie by the server, and a soft
                    // refresh reuses the document that already has the stale one.
                    window.location.reload();
                  }}
                >
                  Reload the page
                </Button>
              )}
            </Stack>
          </div>
        )}

        <TextField
          id={emailId}
          ref={emailRef}
          label="Email"
          name="email"
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
          }}
          autoComplete="username"
          // The operator opens this several times a day on a phone.
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          // §8.10, "the right keyboard, always" — applied to the Enter key as
          // well as the letters. "next" moves to the password; the default
          // "Go" would submit a form with one field filled in.
          enterKeyHint="next"
          required
          disabled={isSubmitting}
          {...reveal}
          {...(emailError === undefined ? {} : { error: emailError })}
          /*
           * The form-level message is described by both inputs.
           *
           * Without this, a screen-reader user who hears the alert once and
           * then tabs back into the field hears nothing at all about why the
           * form refused them — the alert is announced on arrival and then it
           * is just text sitting somewhere above.
           */
          {...(failure === null ? {} : { extraDescribedBy: errorId })}
        />

        <TextField
          id={passwordId}
          ref={passwordRef}
          label="Password"
          name="password"
          type={passwordVisible ? 'text' : 'password'}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
          }}
          autoComplete="current-password"
          enterKeyHint="go"
          required
          disabled={isSubmitting}
          {...reveal}
          {...(passwordError === undefined ? {} : { error: passwordError })}
          {...(failure === null ? {} : { extraDescribedBy: errorId })}
          /*
            Reveal, not "show password forever".

            A twelve-plus character passphrase typed on a phone keyboard at
            midnight is the most common reason a correct password is entered
            wrongly, and without a toggle the only remedy is to clear the field
            and start again. Hidden by default, never persisted, and the label
            changes with the state so a screen reader hears which way it is.
          */
          trailingAction={
            <IconButton
              icon={passwordVisible ? 'media.hide' : 'media.show'}
              label={passwordVisible ? 'Hide password' : 'Show password'}
              variant="ghost"
              size="sm"
              disabled={isSubmitting}
              onClick={() => {
                setPasswordVisible((visible) => !visible);
              }}
            />
          }
        />

        <Button type="submit" variant="primary" fullWidth isLoading={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>

        {/*
          Recovery, such as it honestly is.

          §5.12's rule is that a failure state must be true. There is no
          password reset and no magic link in this build, so the page says so
          and says what to do instead, rather than offering a "Forgot password?"
          link to a route that does not exist. A `passwordReset` rate-limit rule
          already sits in `packages/api/src/middleware/rate-limit.ts` guarding
          the feature this paragraph is standing in for.

          Native `<details>`: keyboard operable, screen-reader announced, and
          state-free, so it costs nothing on a page that must render before
          anything else does.
        */}
        <details className="auth-recovery">
          <summary className="auth-recovery__summary">Trouble signing in?</summary>

          <Stack gap="3" className="auth-recovery__body">
            <Text role="body-sm" tone="secondary">
              There is no password reset from this screen yet. Until there is, reset the password
              from your auth provider&rsquo;s dashboard — the same place the account lives.
            </Text>

            {pending.length > 0 && (
              <Text role="body-sm" tone="secondary">
                {pending.map((strategy) => strategy.label).join(' and ')}{' '}
                {pending.length === 1 ? 'is' : 'are'} the intended way in (§5.4) and{' '}
                {pending.length === 1 ? 'is' : 'are'} not enabled — both need configuration on the
                auth provider that this deployment does not have.
              </Text>
            )}

            <Text role="body-sm" tone="tertiary">
              If the page refuses you twice with the same message and you are certain of the
              password, reload once before trying again: the most common cause is a sign-in token
              that expired while the tab was open.
            </Text>
          </Stack>
        </details>
      </Stack>
    </form>
  );
}
