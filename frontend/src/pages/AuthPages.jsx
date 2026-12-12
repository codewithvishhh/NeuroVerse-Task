import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { authApi } from "../api/authApi.js";
import { getApiError } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from "../utils/validators.js";
import { zodResolver } from "../utils/formResolver.js";
import { Alert, Button, Input, PasswordInput } from "../components/Ui.jsx";

function AuthCard({ eyebrow, title, description, children }) {
  return <section className="auth-card">
    <p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="auth-description">{description}</p>{children}
  </section>;
}

function ServerMessage({ message, onClose }) { return message ? <Alert kind="error" onClose={onClose}>{message}</Alert> : null; }

export function LoginPage() {
  const { login, notice, clearNotice } = useAuth();
  const location = useLocation();
  const [successMessage] = useState(location.state?.message || "");
  const navigate = useNavigate();
  const [serverError, setServerError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  async function submit(values) {
    setServerError("");
    try {
      const user = await login(values);
      const destination = location.state?.from?.pathname || "/dashboard";
      navigate(destination === "/login" ? "/dashboard" : destination, { replace: true, state: { signedInAs: user.name } });
    } catch (error) {
      const code = error?.response?.data?.error?.code;
      if (code === "ACCOUNT_INACTIVE") setServerError("This account is inactive. Contact your administrator.");
      else if (code === "ACCOUNT_SUSPENDED") setServerError("This account is suspended. Contact your administrator.");
      else if (code === "INVALID_CREDENTIALS") setServerError("Email or password is incorrect.");
      else setServerError(getApiError(error, "We couldn't sign you in. Please try again."));
    }
  }

  return <AuthCard eyebrow="WELCOME BACK" title="Sign in" description="Use your work account to continue to the portal.">
    {successMessage && <Alert kind="success">{successMessage}</Alert>}
    {(notice || serverError) && <ServerMessage message={serverError || notice} onClose={() => { setServerError(""); clearNotice(); }} />}
    <form className="form-stack" onSubmit={handleSubmit(submit)} noValidate>
      <Input label="Email address" type="email" autoComplete="email" placeholder="you@company.com" error={errors.email?.message} {...register("email")} />
      <PasswordInput label="Password" autoComplete="current-password" placeholder="Enter your password" error={errors.password?.message} {...register("password")} />
      <div className="form-inline-links"><span></span><Link to="/forgot-password">Forgot password?</Link></div>
      <Button type="submit" loading={isSubmitting} className="button-full">Sign in</Button>
    </form>
    <p className="auth-switch">New to the portal? <Link to="/register">Create an account</Link></p>
  </AuthCard>;
}

export function RegisterPage() {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState("");
  const [success, setSuccess] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(registerSchema), defaultValues: { name: "", email: "", password: "", confirmPassword: "" } });
  async function submit(values) {
    setServerError("");
    try {
      const { confirmPassword, ...body } = values;
      await authApi.register(body);
      setSuccess(true);
      window.setTimeout(() => navigate("/login", { replace: true, state: { message: "Your account is ready. Sign in to continue." } }), 1300);
    } catch (error) {
      setServerError(getApiError(error, "We couldn't create your account."));
    }
  }
  return <AuthCard eyebrow="NEW ACCOUNT" title="Create account" description="Register with your name and work email.">
    {success ? <Alert kind="success">Account created. Taking you to sign in…</Alert> : <>
      <ServerMessage message={serverError} onClose={() => setServerError("")} />
      <form className="form-stack" onSubmit={handleSubmit(submit)} noValidate>
        <Input label="Full name" autoComplete="name" placeholder="Your name" error={errors.name?.message} {...register("name")} />
        <Input label="Email address" type="email" autoComplete="email" placeholder="you@company.com" error={errors.email?.message} {...register("email")} />
        <PasswordInput label="Password" autoComplete="new-password" placeholder="At least 14 characters" error={errors.password?.message} {...register("password")} />
        <PasswordInput label="Confirm password" autoComplete="new-password" placeholder="Type the password again" error={errors.confirmPassword?.message} {...register("confirmPassword")} />
        <p className="field-hint">Use at least 14 characters with uppercase, lowercase, a number, and a symbol.</p>
        <Button type="submit" loading={isSubmitting} className="button-full">Create account</Button>
      </form>
      <p className="auth-switch">Already registered? <Link to="/login">Sign in</Link></p>
    </>}
  </AuthCard>;
}

export function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  const [serverError, setServerError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: "" } });
  async function submit(values) {
    setMessage(""); setServerError("");
    try { await authApi.forgotPassword(values); setMessage("If an account exists, a reset link has been sent."); }
    catch (error) { setServerError(getApiError(error, "We couldn't send the request. Try again shortly.")); }
  }
  return <AuthCard eyebrow="ACCOUNT RECOVERY" title="Forgot password" description="Enter the email address connected to your account.">
    {message ? <Alert kind="success">{message}</Alert> : <>
      <ServerMessage message={serverError} onClose={() => setServerError("")} />
      <form className="form-stack" onSubmit={handleSubmit(submit)} noValidate>
        <Input label="Email address" type="email" autoComplete="email" placeholder="you@company.com" error={errors.email?.message} {...register("email")} />
        <Button type="submit" loading={isSubmitting} className="button-full">Send reset link</Button>
      </form>
    </>}
    <p className="auth-switch"><Link to="/login">Back to sign in</Link></p>
  </AuthCard>;
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const navigate = useNavigate();
  const [serverError, setServerError] = useState("");
  const [success, setSuccess] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(resetPasswordSchema), defaultValues: { token, password: "", confirmPassword: "" } });
  async function submit(values) {
    setServerError("");
    try {
      const { confirmPassword, ...body } = values;
      await authApi.resetPassword(body);
      setSuccess(true);
      window.setTimeout(() => navigate("/login", { replace: true, state: { message: "Password reset. Sign in with your new password." } }), 1500);
    } catch (error) {
      const code = error?.response?.data?.error?.code;
      if (["RESET_TOKEN_INVALID", "RESET_TOKEN_EXPIRED", "RESET_TOKEN_USED", "INVALID_RESET_TOKEN"].includes(code)) setServerError("This reset link is invalid, expired, or has already been used. Request a new link to continue.");
      else setServerError(getApiError(error, "We couldn't reset your password."));
    }
  }
  return <AuthCard eyebrow="ACCOUNT RECOVERY" title="Set a new password" description="Choose a strong password for your account.">
    {success ? <Alert kind="success">Password updated. Taking you to sign in…</Alert> : <>
      <ServerMessage message={serverError || (!token ? "This reset link is invalid or missing its token." : "")} onClose={() => setServerError("")} />
      <form className="form-stack" onSubmit={handleSubmit(submit)} noValidate>
        <input type="hidden" {...register("token")} />
        <PasswordInput label="New password" autoComplete="new-password" placeholder="At least 14 characters" error={errors.password?.message} {...register("password")} />
        <PasswordInput label="Confirm new password" autoComplete="new-password" placeholder="Type the password again" error={errors.confirmPassword?.message} {...register("confirmPassword")} />
        <p className="field-hint">Use at least 14 characters with uppercase, lowercase, a number, and a symbol.</p>
        <Button type="submit" loading={isSubmitting} disabled={!token} className="button-full">Reset password</Button>
      </form>
    </>}
    <p className="auth-switch"><Link to="/login">Back to sign in</Link></p>
  </AuthCard>;
}
