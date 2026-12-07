import type { FirebaseWebConfig } from '../config'

/**
 * Continue with Google, or sign up with an email, on the web (docs/features/
 * auth.md): Firebase proves the Google account - or the email, by the link it
 * sends - then the API signs the person in or makes their account. Firebase
 * only proves it - nothing of it is kept in the browser.
 */
export interface GoogleSignIn {
  /** Loads the sign-in code ahead of the click, so the browser lets its popup open. */
  prepare(): void
  /** Google's account picker; a token proving the chosen account, or null when it was closed. */
  signIn(): Promise<string | null>
  /** A fresh token for the account just picked. */
  currentToken(): Promise<string>
  /**
   * Email sign-up: Firebase makes the email account (or picks up one waiting
   * for its link, with the same password) and emails the confirmation link.
   * True when the email is confirmed already - no link needed.
   */
  startEmail(email: string, password: string): Promise<boolean>
  /** The confirmation link again. */
  resendEmail(): Promise<void>
  /** Once the link was tapped: a token saying the email is confirmed; null while it isn't yet. */
  confirmedEmailToken(): Promise<string | null>
  /** Firebase forgets the person: Mela has the account now. */
  finish(): Promise<void>
}

/** Worded for the person: what went wrong with Google sign-in. */
export class GoogleSignInError extends Error {}

type FirebaseAuth = import('firebase/auth').Auth
type Firebase = typeof import('firebase/auth')

export function firebaseGoogleSignIn(config: FirebaseWebConfig): GoogleSignIn {
  let loading: Promise<{ auth: FirebaseAuth; firebase: Firebase }> | null = null
  let ready: { auth: FirebaseAuth; firebase: Firebase } | null = null

  // Its own chunk: most visitors only watch.
  const load = () =>
    (loading ??= (async () => {
      const [{ initializeApp }, firebase] = await Promise.all([import('firebase/app'), import('firebase/auth')])
      const app = initializeApp(config, 'mela-web')
      const auth = firebase.initializeAuth(app, {
        persistence: firebase.inMemoryPersistence,
        popupRedirectResolver: firebase.browserPopupRedirectResolver,
      })
      ready = { auth, firebase }
      return ready
    })().catch((error: unknown) => {
      loading = null
      throw error
    }))

  return {
    prepare: () => void load().catch(() => undefined),

    async signIn() {
      // Straight from the click once loaded: browsers only let a popup open from one.
      const { auth, firebase } = ready ?? (await load())
      try {
        const credential = await firebase.signInWithPopup(auth, new firebase.GoogleAuthProvider())
        return await credential.user.getIdToken()
      } catch (error) {
        const code = (error as { code?: unknown }).code
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null
        throw new GoogleSignInError(messageFor(code))
      }
    },

    async currentToken() {
      const user = (ready ?? (await load())).auth.currentUser
      if (!user) throw new GoogleSignInError('That took too long. Please continue with Google again.')
      return user.getIdToken(true)
    },

    async startEmail(email, password) {
      const { auth, firebase } = ready ?? (await load())
      try {
        const earlier = auth.currentUser
        if (earlier && earlier.email?.toLowerCase() !== email.toLowerCase()) {
          await earlier.delete().catch(() => undefined)
          await auth.signOut().catch(() => undefined)
        }
        let credential: import('firebase/auth').UserCredential
        try {
          credential = await firebase.createUserWithEmailAndPassword(auth, email, password)
        } catch (error) {
          // Signed up before without confirming: the same password picks it up.
          if (codeOf(error) !== 'auth/email-already-in-use') throw error
          credential = await firebase.signInWithEmailAndPassword(auth, email, password)
        }
        if (credential.user.emailVerified) return true
        await firebase.sendEmailVerification(credential.user)
        return false
      } catch (error) {
        throw new GoogleSignInError(emailMessageFor(codeOf(error)))
      }
    },

    async resendEmail() {
      const { auth, firebase } = ready ?? (await load())
      const user = auth.currentUser
      if (!user) throw new GoogleSignInError(START_AGAIN)
      try {
        await firebase.sendEmailVerification(user)
      } catch (error) {
        throw new GoogleSignInError(emailMessageFor(codeOf(error)))
      }
    },

    async confirmedEmailToken() {
      const { auth, firebase } = ready ?? (await load())
      const user = auth.currentUser
      if (!user) throw new GoogleSignInError(START_AGAIN)
      try {
        await firebase.reload(user)
        if (!user.emailVerified) return null
        // Refreshed, so the token itself says the email is confirmed.
        return await user.getIdToken(true)
      } catch (error) {
        throw new GoogleSignInError(emailMessageFor(codeOf(error)))
      }
    },

    async finish() {
      const user = ready?.auth.currentUser
      if (!ready || !user) return
      await user.delete().catch(() => undefined)
      await ready.auth.signOut().catch(() => undefined)
    },
  }
}

const START_AGAIN = 'That took too long. Please start again.'

function codeOf(error: unknown): unknown {
  return (error as { code?: unknown }).code
}

function emailMessageFor(code: unknown): string {
  switch (code) {
    case 'auth/invalid-email':
      return 'Enter a valid email address.'
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'Choose a stronger password - at least 8 characters.'
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/user-mismatch':
      return 'This email is already waiting for confirmation with another password, or it uses Google. Use that password, or Continue with Google.'
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a few minutes, then try again.'
    case 'auth/network-request-failed':
      return "Can't reach the server. Check your connection."
    case 'auth/operation-not-allowed':
      return "Signing up with email isn't set up yet."
    case 'auth/user-not-found':
    case 'auth/user-token-expired':
    case 'auth/requires-recent-login':
      return START_AGAIN
    default:
      return 'Something went wrong. Try again.'
  }
}

function messageFor(code: unknown): string {
  switch (code) {
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google window. Allow pop-ups for this page, then try again.'
    case 'auth/network-request-failed':
      return "Can't reach Google right now. Check your connection."
    case 'auth/unauthorized-domain':
    case 'auth/operation-not-allowed':
    case 'auth/invalid-api-key':
      return "Google sign-in isn't set up for this page yet."
    default:
      return "Couldn't sign in with Google. Try again."
  }
}
