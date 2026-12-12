import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { profileApi } from "../api/profileApi.js";
import { getApiError } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { changePasswordSchema, profileSchema } from "../utils/validators.js";
import { zodResolver } from "../utils/formResolver.js";
import { Alert, Badge, Button, Card, Input, PasswordInput, Spinner } from "../components/Ui.jsx";

export function ProfilePage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [profileNotice, setProfileNotice] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordNotice, setPasswordNotice] = useState("");

  const profileForm = useForm({ resolver: zodResolver(profileSchema), defaultValues: { name: "" } });
  const { reset: resetProfileForm } = profileForm;
  const passwordForm = useForm({ resolver: zodResolver(changePasswordSchema), defaultValues: { currentPassword: "", password: "", confirmPassword: "" } });

  useEffect(() => {
    let active = true;
    profileApi.get().then((value) => {
      if (!active) return;
      setProfile(value);
      resetProfileForm({ name: value.name });
    }).catch((error) => { if (active) setProfileError(getApiError(error, "Profile couldn't be loaded.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [resetProfileForm]);

  async function saveProfile(values) {
    setProfileError(""); setProfileNotice("");
    try {
      const updated = await profileApi.update(values);
      setProfile(updated);
      setUser((current) => current ? { ...current, ...updated } : current);
      resetProfileForm({ name: updated.name });
      setProfileNotice("Your profile was updated.");
    } catch (error) { setProfileError(getApiError(error, "Profile couldn't be updated.")); }
  }

  async function changePassword(values) {
    setPasswordError(""); setPasswordNotice("");
    try {
      const { message } = await profileApi.changePassword(values);
      passwordForm.reset();
      setUser(null);
      navigate("/login", { replace: true, state: { message: message || "Password changed. Sign in again with your new password." } });
    } catch (error) { setPasswordError(getApiError(error, "Password couldn't be changed.")); }
  }

  return <div className="page-stack page-narrow-wide">
    <div className="page-heading"><div><p className="eyebrow">ACCOUNT</p><h1>My profile</h1><p className="muted">Manage your account details and password.</p></div></div>
    {loading ? <div className="loading-panel"><Spinner label="Loading profile" /></div> : profileError ? <Alert kind="error">{profileError}</Alert> : <>
      <Card title="Profile details" description="Your role and account status are managed by an administrator.">
        {profileNotice && <Alert kind="success" onClose={() => setProfileNotice("")}>{profileNotice}</Alert>}
        <dl className="profile-summary profile-summary-grid">
          <div><dt>Email address</dt><dd>{profile.email}</dd></div><div><dt>Account status</dt><dd><Badge tone={profile.status}>{profile.status}</Badge></dd></div>
          <div className="profile-full-row"><dt>Assigned roles</dt><dd className="chip-list">{profile.roles.map((role) => <Badge key={role.id}>{role.name}</Badge>)}</dd></div>
        </dl>
        <form className="form-stack profile-form" onSubmit={profileForm.handleSubmit(saveProfile)} noValidate>
          <Input label="Full name" autoComplete="name" error={profileForm.formState.errors.name?.message} {...profileForm.register("name")} />
          <div className="form-end"><Button type="submit" loading={profileForm.formState.isSubmitting}>Save name</Button></div>
        </form>
      </Card>
      <Card title="Change password" description="Changing your password signs out all sessions. Sign in again afterward.">
        {passwordError && <Alert kind="error" onClose={() => setPasswordError("")}>{passwordError}</Alert>}
        {passwordNotice && <Alert kind="success">{passwordNotice}</Alert>}
        <form className="form-stack profile-form" onSubmit={passwordForm.handleSubmit(changePassword)} noValidate>
          <PasswordInput label="Current password" autoComplete="current-password" error={passwordForm.formState.errors.currentPassword?.message} {...passwordForm.register("currentPassword")} />
          <PasswordInput label="New password" autoComplete="new-password" placeholder="At least 14 characters" error={passwordForm.formState.errors.password?.message} {...passwordForm.register("password")} />
          <PasswordInput label="Confirm new password" autoComplete="new-password" error={passwordForm.formState.errors.confirmPassword?.message} {...passwordForm.register("confirmPassword")} />
          <p className="field-hint">Use at least 14 characters with uppercase, lowercase, a number, and a symbol.</p>
          <div className="form-end"><Button type="submit" loading={passwordForm.formState.isSubmitting}>Change password</Button></div>
        </form>
      </Card>
    </>}
  </div>;
}
