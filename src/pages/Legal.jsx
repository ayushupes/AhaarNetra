import React from 'react';
import { FileText, Lock } from 'lucide-react';

export function PrivacyPolicy() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-5">
      <div className="card-surface rounded-3xl p-7 sm:p-10 space-y-4">
        <div className="flex items-center gap-2 text-[#064E3B] dark:text-[#34D399]">
          <Lock className="w-5 h-5" />
          <h1 className="text-2xl font-extrabold">Privacy Policy</h1>
        </div>
        <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
          Aligned with transparency principles of India&apos;s Digital Personal Data Protection (DPDP)
          framework and GDPR.
        </p>
        <div className="space-y-3 text-sm text-[#3F4E48] dark:text-[#B7C7C0] leading-relaxed">
          <p>
            <strong>1. Guest-First Access:</strong> You can scan barcodes, view product analyses,
            use Netra Knowledge, and compare products without creating an account.
          </p>
          <p>
            <strong>2. Explicit Consent for Health Preferences:</strong> Allergies, dietary
            restrictions, and declared health considerations are stored only if you explicitly
            opt in via the consent checkbox.
          </p>
          <p>
            <strong>3. Data Export & Deletion:</strong> Authenticated users can export all stored
            data in JSON format or permanently delete their account and associated personal records at
            any time from the Profile page.
          </p>
          <p>
            <strong>4. Offline & Social Privacy:</strong> Offline PWA caches and shareable product
            analysis cards never include personal health information, allergies, or credentials.
          </p>
        </div>
      </div>
    </div>
  );
}

export function TermsDisclaimers() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-5">
      <div className="card-surface rounded-3xl p-7 sm:p-10 space-y-4">
        <div className="flex items-center gap-2 text-[#B88B4A] dark:text-[#D4AF77]">
          <FileText className="w-5 h-5" />
          <h1 className="text-2xl font-extrabold">Terms & Scientific Disclaimers</h1>
        </div>
        <div className="space-y-3 text-sm text-[#3F4E48] dark:text-[#B7C7C0] leading-relaxed">
          <p>
            <strong>Not Medical Advice:</strong> Aahar_Netra provides educational consumer
            product intelligence. It does not provide medical diagnoses, prescribe treatments, or
            guarantee individual safety. Always consult a qualified physician or registered dietitian
            for clinical conditions or severe allergies.
          </p>
          <p>
            <strong>Application-Specific Scores:</strong> Aahar Health Scores (0–100) are
            informational composite indicators derived from deterministic rules and available label
            data. They are not official FSSAI, FDA, EFSA, or WHO safety ratings.
          </p>
          <p>
            <strong>Product Formulations Vary:</strong> Manufacturers frequently update recipes by
            country and batch. Always verify the physical label in your hand before consuming or
            applying a product, especially for life-threatening allergies.
          </p>
        </div>
      </div>
    </div>
  );
}
