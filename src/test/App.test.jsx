import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppProvider } from '../context/AppContext';
import { AppRoutes } from '../App';
import { RiskBadge } from '../components/RiskBadge';
import { ScoreGauge } from '../components/ScoreGauge';
import { extractValidBarcodeFromText, getZxingReader, isValidGs1Barcode } from '../utils/barcodeDecoder';

describe('Aahar_Netra UI & Accessibility Components', () => {
  it('renders personal food companion Home with Scan Food, Ask Ahaar, Today summary, and branding', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </AppProvider>
    );
    expect(await screen.findByText(/What would you like to know\?/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Scan Food/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Ask Ahaar/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Today/i)).toBeInTheDocument();
    expect(screen.getAllByText(/POWERED BY/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/ॐ नमः शिवाय/)).toBeInTheDocument();
    expect(screen.getByText(/हर हर महादेव/)).toBeInTheDocument();
  });

  it('switches language to Hindi and toggles Aa Bigger text in header', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </AppProvider>
    );
    await screen.findByText(/What would you like to know\?/i);

    const biggerBtn = screen.getByRole('button', { name: /Aa Bigger text/i });
    fireEvent.click(biggerBtn);
    expect(localStorage.getItem('aahar_text_size')).toBe('large');
    expect(document.documentElement.classList.contains('text-scale-large')).toBe(true);

    const langBtn = screen.getByRole('button', { name: /Switch language between English and Hindi/i });
    fireEvent.click(langBtn);
    expect(await screen.findByText(/आज आप क्या जानना चाहेंगे\?/)).toBeInTheDocument();
  });

  it('renders Health Help separately with emergency guidance and non-diagnostic wording', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/health-help']}>
          <AppRoutes />
        </MemoryRouter>
      </AppProvider>
    );
    expect(await screen.findByText(/CARE & DOCTOR GUIDANCE/i)).toBeInTheDocument();
    expect(screen.getByText(/Emergency \/ Urgent Red-Flag Signs/i)).toBeInTheDocument();
  });

  it('renders RiskBadge with text label and ScoreGauge handling insufficient data', () => {
    render(
      <>
        <RiskBadge classification="Low concern" />
        <ScoreGauge
          healthScore={{
            rule_version: 'v1.0.0',
            overall_score: null,
            band: 'Insufficient data',
            band_disclaimer: 'Informational indicator only.',
            data_confidence_label: 'low',
            data_confidence_score: 20,
            is_sufficient_data: false,
          }}
        />
      </>
    );
    expect(screen.getByText('Low concern')).toBeInTheDocument();
    expect(screen.getByText('Insufficient data')).toBeInTheDocument();
  });

  it('validates GS1 check digits and extracts barcodes from OCR text fallback', () => {
    expect(isValidGs1Barcode('8901058851755')).toBe(true);
    expect(isValidGs1Barcode('8909106030176')).toBe(true);
    expect(isValidGs1Barcode('8901058851750')).toBe(false);
    expect(extractValidBarcodeFromText('MRP Rs. 20\n8 909106 030176\nNet Wt 85g')).toBe('8909106030176');
    expect(extractValidBarcodeFromText('Batch 1234567890123')).toBe(null);
    expect(typeof getZxingReader().decodeWithState).toBe('function');
  });

  it('renders passwordless Email OTP login and Ahaar Avatar Voice Companion', async () => {
    const authView = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/auth']}>
          <AppRoutes />
        </MemoryRouter>
      </AppProvider>
    );
    expect(await screen.findByText(/SIGN IN WITHOUT PASSWORDS/i)).toBeInTheDocument();
    expect(screen.getByText(/Send verification code/i)).toBeInTheDocument();
    authView.unmount();

    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/ahaar']}>
          <AppRoutes />
        </MemoryRouter>
      </AppProvider>
    );
    expect(await screen.findByText(/WHAT'S ON YOUR/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Talk to Ahaar/i).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('img', { name: /Ahaar companion is/i }).length).toBeGreaterThan(0);
  });
});
