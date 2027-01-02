import type { Metadata } from "next";
import { LegalPage, SupportEmail } from "@/components/LegalPage";
import { APP_NAME, COMPANY, SITE } from "@/lib/legal";

export const metadata: Metadata = {
  title: `Privacy Policy · ${APP_NAME}`,
  description: `How ${APP_NAME} handles your lists, photos and account.`,
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        {APP_NAME} is a grocery list, meal planning and nutrition app made by {COMPANY} (&quot;we&quot;,
        &quot;us&quot;). This policy explains what information the app uses, why, and the choices you
        have. It covers the website at {SITE} and the {APP_NAME} apps on Google Play and the Apple App
        Store, which open the same website.
      </p>

      <h2>The short version</h2>
      <ul>
        <li>You can use the free list tools without an account. Your lists then stay on your phone.</li>
        <li>We never sell your information, and we don&apos;t show you ads based on it.</li>
        <li>
          Photos you take for AI features are sent to our AI provider to be read, then thrown away. We
          don&apos;t keep them on our servers.
        </li>
        <li>You can delete your account and everything saved with it at any time.</li>
      </ul>

      <h2>Information on your phone</h2>
      <p>
        Your grocery lists, pantry items, recipes, meal and holiday plans, settings and Nutrition Tracker
        entries are saved in your phone&apos;s browser storage so the app works quickly and offline. This
        stays on your device unless you sign in, and you can clear it by clearing the app&apos;s or
        browser&apos;s site data.
      </p>

      <h2>Your account</h2>
      <p>If you sign up, we store:</p>
      <ul>
        <li>your email address and a scrambled (hashed) version of your password, never the password itself;</li>
        <li>your plan, trial dates and subscription status, or a beta tester code you redeemed;</li>
        <li>
          the lists and plans you choose to save to your account, so they follow you to another phone;
        </li>
        <li>
          the diet rules, daily limits and nutrition numbers you confirm in the Nutrition Tracker and
          Kitchen settings (not the photos used to read them);
        </li>
        <li>a daily count of how many AI requests you made, used to keep the service fair. It expires after two days.</li>
      </ul>
      <p>
        Account data is stored with our database provider, Upstash, on servers in the United States.
        A sign-in cookie keeps you logged in on your phone.
      </p>

      <h2>Photos, text and the AI features</h2>
      <p>
        Pro features such as What&apos;s My Stock, pantry and receipt photos, Check A Flyer, Nutrition
        Tracker food and label photos, diet sheet reading, recipe import and meal ideas send the photo,
        text or link you give them to Anthropic, the company that makes the Claude AI, so it can read it
        and send back a result. We send only what that one feature needs. We don&apos;t store these
        photos on our servers, and Anthropic does not use them to train its AI under its commercial
        terms.
      </p>
      <p>
        When you import a recipe from a link, our server fetches that public web page to read the recipe.
      </p>

      <h2>Voice input, camera and notifications</h2>
      <ul>
        <li>
          <strong>Voice:</strong> the microphone button uses your phone&apos;s built-in speech
          recognition. Your phone or browser maker (such as Google or Apple) turns speech into text under
          their own privacy policy. We receive only the text.
        </li>
        <li>
          <strong>Camera and photos:</strong> used only when you tap to take or pick a photo.
        </li>
        <li>
          <strong>Notifications:</strong> used only for the reminders you turn on, such as Countdown
          leftover and expiry alerts.
        </li>
      </ul>

      <h2>Payments</h2>
      <p>
        Pro subscriptions are handled by Stripe. Your card details go straight to Stripe and never touch
        our servers. We receive your subscription status, plan and a Stripe customer number. Stripe&apos;s
        use of your information is covered by the Stripe Privacy Policy.
      </p>

      <h2>Usage statistics</h2>
      <p>
        We may count how features are used (for example, how many people open Shopping Mode) with an
        analytics service such as PostHog or Google Analytics, to learn what to improve. These counts are
        not used for advertising and do not include the contents of your lists or photos.
      </p>

      <h2>Feedback you send</h2>
      <p>
        If you send feedback from the app, we receive your message and any email address you include, by
        email through our email provider, Resend. We use it only to reply and improve the app.
      </p>

      <h2>Who we share information with</h2>
      <p>
        Only the service providers named above (Upstash, Anthropic, Stripe, our hosting provider Vercel,
        Resend, and an analytics provider if used), and only to run the app. We may also share
        information if the law requires it. We do not sell or rent your information.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep your account information until you delete your account. When you delete it, your account,
        saved lists and Nutrition Tracker data are removed from our database right away and your
        subscription is cancelled. Stripe keeps payment records it must keep by law.
      </p>

      <h2>Your choices and rights</h2>
      <ul>
        <li>Use the app without an account, so nothing is stored on our servers.</li>
        <li>
          Delete your account in the app under <strong>Settings → Account → Delete account</strong>, or
          see <a href="/delete-account">how to delete your account</a>.
        </li>
        <li>
          Ask us for a copy of your information, or to correct it, by emailing <SupportEmail />.
        </li>
      </ul>
      <p>
        Depending on where you live, such as California or the European Union, you may have additional
        rights over your information. Email us and we will help.
      </p>

      <h2>Children</h2>
      <p>
        {APP_NAME} is meant for adults who do the household shopping. It is not directed at children
        under 13, and we do not knowingly collect information from them. If you believe a child has given
        us information, email us and we will delete it.
      </p>

      <h2>Security</h2>
      <p>
        Everything travels over an encrypted connection (HTTPS), passwords are stored hashed, and keys
        for our service providers are kept on our servers, never in the app.
      </p>

      <h2>Changes</h2>
      <p>
        If we change this policy, we will update the date at the top. For important changes, we will
        also tell you in the app.
      </p>

      <h2>Contact</h2>
      <p>
        {COMPANY} · <SupportEmail />
      </p>
    </LegalPage>
  );
}
