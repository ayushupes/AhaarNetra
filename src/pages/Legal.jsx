import React from 'react';
import { FileText, Lock } from 'lucide-react';

export function PrivacyPolicy() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-5">
      <div className="card-surface rounded-3xl p-7 sm:p-10 space-y-4">
        <div className="flex items-center gap-2 text-[#2FBF71]">
          <Lock className="w-5 h-5" />
          <h1 className="text-2xl font-extrabold text-[#F3F3F5]">Privacy Policy</h1>
        </div>
        <p className="text-xs text-[#B4B6C0]">
          Aligned with the transparency principles of India&apos;s Digital Personal Data Protection (DPDP)
          framework and GDPR.
        </p>
        <div className="space-y-3 text-sm text-[#CFD0D7] leading-relaxed">
          <p>
            <strong>1. Guest-First Access:</strong> You can scan barcodes, view food analyses,
            browse the Ingredient Encyclopedia, and compare products without creating an account.
          </p>
          <p>
            <strong>2. Explicit Consent for Health Preferences:</strong> Allergies, dietary
            restrictions, and declared health considerations are stored only if you explicitly
            opt in via the consent checkbox.
          </p>
          <p>
            <strong>3. Data Export &amp; Deletion:</strong> Authenticated users can export all stored
            data in JSON format or permanently delete their account and associated personal records at
            any time from the You (Profile) page.
          </p>
          <p>
            <strong>4. Offline &amp; Social Privacy:</strong> Offline PWA caches and shareable product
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
        <div className="flex items-center gap-2 text-[#E8B04B]">
          <FileText className="w-5 h-5" />
          <h1 className="text-2xl font-extrabold text-[#F3F3F5]">Terms &amp; Scientific Disclaimers</h1>
        </div>
        <div className="space-y-3 text-sm text-[#CFD0D7] leading-relaxed">
          <p>
            <strong>Not Medical Advice:</strong> Aahar Netra provides educational consumer
            product intelligence. It does not provide medical diagnoses, prescribe treatments, or
            guarantee individual safety. Always consult a qualified physician or registered dietitian
            for clinical conditions or severe allergies.
          </p>
          <p>
            <strong>Application-Specific Indicators:</strong> Health scores (0–100) are
            informational composite indicators derived from deterministic rules and available label
            data. They are not official FSSAI, FDA, EFSA, or WHO safety certifications.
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
