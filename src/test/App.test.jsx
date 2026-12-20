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
  it('renders Tandav Home page with Shiva lockup, Scan CTA, goal tiles, and @trinetra_tandav', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </AppProvider>
    );
    expect(await screen.findByText(/KNOW WHAT'S IN/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Scan a food pack/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/POWERED BY/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/IN COLLAB WITH/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/ॐ नमः शिवाय/)).toBeInTheDocument();
    expect(screen.getByText(/हर हर महादेव/)).toBeInTheDocument();
    expect(screen.getAllByText(/@trinetra_tandav/i).length).toBeGreaterThan(0);
  });

  it('switches language to Hindi and toggles Aa Bigger text in header', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </AppProvider>
    );
    await screen.findByText(/KNOW WHAT'S IN/i);

    const biggerBtn = screen.getByRole('button', { name: /Aa Bigger text/i });
    fireEvent.click(biggerBtn);
    expect(localStorage.getItem('aahar_text_size')).toBe('large');
    expect(document.documentElement.classList.contains('text-scale-large')).toBe(true);

    const langBtn = screen.getByRole('button', { name: /Switch language between English and Hindi/i });
    fireEvent.click(langBtn);
    expect(await screen.findByText(/जानें आपके खाने में/)).toBeInTheDocument();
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
});
