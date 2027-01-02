import type { Metadata } from "next";
import { LegalPage, SupportEmail } from "@/components/LegalPage";
import { APP_NAME, COMPANY, SITE } from "@/lib/legal";

export const metadata: Metadata = {
  title: `Terms of Use · ${APP_NAME}`,
  description: `The terms for using ${APP_NAME}.`,
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use">
      <p>
        These terms are an agreement between you and {COMPANY} (&quot;we&quot;, &quot;us&quot;) for
        using {APP_NAME}, at {SITE} and in our apps on Google Play and the Apple App Store. By using the
        app, you agree to them. Please also read our <a href="/privacy">Privacy Policy</a>.
      </p>

      <h2>Using the app</h2>
      <p>
        The free list tools are free to use without an account. You are responsible for keeping your
        password private and for what happens under your account. Please don&apos;t misuse the app, for
        example by trying to break it, overload it, get around limits or paywalls, or use it to break the
        law.
      </p>

      <h2>Oh Stuffing Pro</h2>
      <ul>
        <li>
          Pro starts with a 7-day free trial. Unless you cancel before the trial ends, it continues as a
          paid subscription at the price shown when you sign up (currently $1.99 per week or $39.99 per
          year, in US dollars).
        </li>
        <li>
          Subscriptions renew automatically at the end of each period until you cancel. You can cancel
          any time in <strong>Settings → Account → Manage subscription</strong>, and Pro stays on until
          the end of the period you already paid for.
        </li>
        <li>
          Payments are handled by Stripe. Except where the law says otherwise, payments are not refunded
          for partly used periods. If something went wrong, email us and we will look at it fairly.
        </li>
        <li>
          If we ever change the price, we will tell you before it applies, and you can cancel before then.
        </li>
        <li>Beta tester codes give free Pro for the time stated with the code and are not charged.</li>
      </ul>

      <h2>AI results, nutrition and food safety</h2>
      <p>
        Features such as What&apos;s My Stock, meal ideas, recipe import, diet sheet reading and the
        Nutrition Tracker use AI to read photos and text. AI can make mistakes. Calorie and nutrient
        numbers are estimates, and aisle sorting, expiry reminders and flyer checks may be wrong.
      </p>
      <p>
        {APP_NAME} is not medical or dietary advice and is not a substitute for a doctor, dietitian or
        nutritionist. Always check food labels yourself for allergies and dietary needs, and follow your
        healthcare provider&apos;s advice. Use your own judgement on food safety, including whether
        leftovers are still safe to eat.
      </p>

      <h2>Your content</h2>
      <p>
        Your lists, recipes, photos and notes are yours. You give us permission to store and process them
        only to run the app for you, as described in the Privacy Policy. Only import recipes you are
        allowed to use.
      </p>

      <h2>Our app</h2>
      <p>
        The {APP_NAME} name, mascot, design and software belong to {COMPANY}. You may use the app for
        your own personal, household use.
      </p>

      <h2>Changes and availability</h2>
      <p>
        We keep improving the app, so features may change, and the app may sometimes be unavailable. We
        may update these terms, and will change the date at the top when we do. If you keep using the
        app after a change, the new terms apply.
      </p>

      <h2>Ending your account</h2>
      <p>
        You can delete your account at any time (see <a href="/delete-account">how</a>). We may suspend
        an account that breaks these terms.
      </p>

      <h2>Disclaimer and limits</h2>
      <p>
        The app is provided &quot;as is&quot;, without warranties of any kind, to the fullest extent the
        law allows. {COMPANY} is not liable for indirect or consequential losses, and our total liability
        for any claim about the app is limited to the amount you paid us in the 12 months before the
        claim. Some places don&apos;t allow these limits, so they may not apply to you.
      </p>

      <h2>App stores</h2>
      <p>
        If you got {APP_NAME} from Google Play or the Apple App Store, that store&apos;s terms also apply
        to your download. These terms are between you and {COMPANY}, not Google or Apple, and we, not
        they, are responsible for the app and its support.
      </p>

      <h2>Contact</h2>
      <p>
        {COMPANY} · <SupportEmail />
      </p>
    </LegalPage>
  );
}
