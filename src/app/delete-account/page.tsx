import type { Metadata } from "next";
import { LegalPage, SupportEmail } from "@/components/LegalPage";
import { APP_NAME } from "@/lib/legal";

export const metadata: Metadata = {
  title: `Delete your account · ${APP_NAME}`,
  description: `How to delete your ${APP_NAME} account and the data saved with it.`,
};

export default function DeleteAccountPage() {
  return (
    <LegalPage title={`Delete your ${APP_NAME} account`}>
      <h2>In the app</h2>
      <ol>
        <li>Open {APP_NAME} and sign in.</li>
        <li>
          Tap <strong>Settings</strong>, then under <strong>Account</strong> tap{" "}
          <strong>Delete account</strong>.
        </li>
        <li>Type your password and tap <strong>Delete my account</strong>.</li>
      </ol>

      <h2>By email</h2>
      <p>
        If you can&apos;t sign in, email <SupportEmail /> from the address you signed up with and ask us
        to delete your account. We will do it within 30 days and write back when it&apos;s done.
      </p>

      <h2>What gets deleted</h2>
      <ul>
        <li>Your email address, password and account.</li>
        <li>Lists, plans and recipes saved to your account.</li>
        <li>Nutrition Tracker diet rules, daily limits and logged numbers saved to your account.</li>
        <li>Your Pro subscription is cancelled, so you won&apos;t be charged again.</li>
      </ul>
      <p>
        This happens right away and can&apos;t be undone. Stripe, our payment provider, keeps records of
        past payments that the law requires. Lists saved only on your phone stay there until you clear
        them or uninstall the app.
      </p>
    </LegalPage>
  );
}
