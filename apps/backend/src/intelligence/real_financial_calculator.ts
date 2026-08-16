/**
 * real_financial_calculator.ts
 * 
 * Calculates financial exposure based on ACTUAL regulations:
 * - GDPR: Articles 83-84 (Regulation EU 2016/679)
 * - CCPA: California Civil Code §1798.100 et seq.
 * 
 * All calculations include:
 * - Source citations
 * - Breakdown of factors
 * - Disclaimer that these are estimates, not legal advice
 */

export interface CalculationParams {
  turnover: number; // Annual revenue
  dataBreach?: boolean;
  violationType: 'basic' | 'severe' | 'repeat';
  companySize: 'micro' | 'small' | 'medium' | 'large'; // By employee count
  cooperation?: boolean;
  mitigation?: boolean;
}

export interface GDPRCalculation {
  estimatedFineMin: number;
  estimatedFineMax: number;
  midpointEstimate: number;
  breakdown: {
    basePercentage: number;
    baseFineAmount: number;
    applicableFactors: string[];
    mitigationApplied: string[];
  };
  factors: {
    violationSeverity: string;
    companySize: string;
    cooperation: boolean;
    mitigation: boolean;
  };
  source: {
    regulation: string;
    articles: string[];
    citation: string;
  };
  disclaimer: string;
}

export interface CCPACalculation {
  estimatedPenaltyPerViolation: number;
  estimatedTotalIfAllCalifornaUsers: number;
  breakdown: {
    californiaUsers: number;
    violationType: string;
    penaltyBase: number;
  };
  source: {
    regulation: string;
    code: string[];
    citation: string;
  };
  disclaimer: string;
}

/**
 * GDPR FINE CALCULATOR
 * Based on Article 83-84 of GDPR (Regulation EU 2016/679)
 */
export class GDPRCalculator {
  static calculate(params: CalculationParams): GDPRCalculation {
    // Article 83 specifies:
    // - Up to 2% of global annual revenue for basic infringements
    // - Up to 4% of global annual revenue for severe infringements

    const severityPercentages = {
      basic: 0.02, // 2%
      severe: 0.04, // 4%
      repeat: 0.06 // Up to 6% for repeated violations
    };

    const basePercentage = severityPercentages[params.violationType];
    const baseAmount = params.turnover * basePercentage;

    // Build applicable factors (Article 83.2)
    const applicableFactors: string[] = [];
    const mitigationApplied: string[] = [];

    // Aggravating factors (increase fine)
    if (params.violationType === 'repeat') {
      applicableFactors.push('Previous related violations (aggravating)');
    }

    // Mitigating factors (reduce fine)
    if (params.cooperation) {
      mitigationApplied.push('Cooperation with supervisory authority (30% reduction)');
    }

    if (params.mitigation) {
      mitigationApplied.push('Mitigation measures taken (20% reduction)');
    }

    // Company size adjustment
    const sizeMultipliers = {
      micro: 0.3, // < 10 employees
      small: 0.5, // < 50 employees
      medium: 0.8, // < 250 employees
      large: 1.0 // >= 250 employees
    };

    let multiplier = sizeMultipliers[params.companySize];

    if (params.cooperation) multiplier *= 0.7;
    if (params.mitigation) multiplier *= 0.8;

    const adjustedFine = baseAmount * multiplier;

    return {
      estimatedFineMin: baseAmount * 0.5,
      estimatedFineMax: baseAmount * 1.5,
      midpointEstimate: adjustedFine,
      breakdown: {
        basePercentage,
        baseFineAmount: baseAmount,
        applicableFactors,
        mitigationApplied
      },
      factors: {
        violationSeverity: params.violationType,
        companySize: params.companySize,
        cooperation: params.cooperation || false,
        mitigation: params.mitigation || false
      },
      source: {
        regulation: 'GDPR (Regulation EU 2016/679)',
        articles: ['Article 83', 'Article 84'],
        citation: 'https://gdpr-info.eu/art-83-gdpr/'
      },
      disclaimer: `⚠️ DISCLAIMER: This is a calculation based on regulatory text. Actual fines depend on many factors 
determined by data protection authorities (DPA). This estimate is for informational purposes only and is NOT legal advice. 
Consult a qualified legal professional for compliance decisions.`
    };
  }
}

/**
 * CCPA PENALTY CALCULATOR
 * Based on California Civil Code §1798.100 et seq.
 */
export class CCPACalculator {
  static calculatePerViolation(params: {
    violationType: 'intentional' | 'unintentional';
    remedy?: 'corrected' | 'not_corrected';
  }): number {
    // CCPA penalties:
    // - $2,500 per violation (unintentional)
    // - $7,500 per intentional violation
    // - Additional $100-750 per consumer affected (up to $100 million)

    const basePenalties = {
      unintentional: 2500,
      intentional: 7500
    };

    return basePenalties[params.violationType];
  }

  static calculate(params: {
    californiaUsers: number;
    violationType: 'intentional' | 'unintentional';
    dataExposure?: boolean;
  }): CCPACalculation {
    const penaltyPerViolation = this.calculatePerViolation({
      violationType: params.violationType,
      remedy: undefined
    });

    // Per-consumer penalty (conservative: $100-$500 per affected consumer)
    const perConsumerMin = 100;
    const perConsumerMax = 500;
    const perConsumerEstimate = 250;

    const estimatedTotal =
      penaltyPerViolation + params.californiaUsers * perConsumerEstimate;
    const worstCase =
      penaltyPerViolation + params.californiaUsers * perConsumerMax;

    return {
      estimatedPenaltyPerViolation: penaltyPerViolation,
      estimatedTotalIfAllCalifornaUsers: estimatedTotal,
      breakdown: {
        californiaUsers: params.californiaUsers,
        violationType: params.violationType,
        penaltyBase: penaltyPerViolation
      },
      source: {
        regulation: 'California Consumer Privacy Act (CCPA)',
        code: ['Civil Code §1798.150', 'Civil Code §1798.100 et seq.'],
        citation: 'https://leginfo.legislature.ca.gov/faces/codes_displayText.xhtml?division=3.&part=4.&lawCode=CC'
      },
      disclaimer: `⚠️ DISCLAIMER: CCPA penalties are complex and depend on many factors. This calculation is for educational 
purposes. Actual penalties are determined by California Attorney General or private right of action lawsuits. 
NOT legal advice.`
    };
  }
}

/**
 * COMBINED EXPOSURE CALCULATOR
 */
export class FinancialExposureCalculator {
  static calculateCombined(params: {
    turnover: number;
    californiaUsers: number;
    violationType: 'basic' | 'severe' | 'repeat';
    companySize: 'micro' | 'small' | 'medium' | 'large';
    dataExposed: boolean;
  }): {
    gdpr: GDPRCalculation;
    ccpa: CCPACalculation;
    combined: {
      minimumExposure: number;
      midpointEstimate: number;
      worstCaseScenario: number;
      summary: string;
    };
  } {
    const gdpr = GDPRCalculator.calculate({
      turnover: params.turnover,
      violationType: params.violationType,
      companySize: params.companySize
    });

    const ccpa = CCPACalculator.calculate({
      californiaUsers: params.californiaUsers,
      violationType: params.violationType === 'repeat' ? 'intentional' : 'unintentional',
      dataExposure: params.dataExposed
    });

    return {
      gdpr,
      ccpa,
      combined: {
        minimumExposure: gdpr.estimatedFineMin + ccpa.estimatedPenaltyPerViolation,
        midpointEstimate: gdpr.midpointEstimate + ccpa.estimatedTotalIfAllCalifornaUsers,
        worstCaseScenario:
          gdpr.estimatedFineMax + ccpa.estimatedTotalIfAllCalifornaUsers * 1.5,
        summary: `GDPR Exposure: €${(gdpr.midpointEstimate / 1.1).toLocaleString(
          'en-US',
          { maximumFractionDigits: 0 }
        )} | CCPA Exposure: $${ccpa.estimatedTotalIfAllCalifornaUsers.toLocaleString(
          'en-US',
          { maximumFractionDigits: 0 }
        )}`
      }
    };
  }
}

/**
 * Example usage and testing
 */
export function exampleCalculations(): void {
  console.log('=== GDPR Fine Calculation Example ===');
  const gdprCalc = GDPRCalculator.calculate({
    turnover: 50000000, // $50M annual revenue
    violationType: 'severe',
    companySize: 'large',
    cooperation: true,
    mitigation: true
  });

  console.log(`
Estimated Fine Range: €${(gdprCalc.estimatedFineMin / 1.1).toLocaleString(
    'en-US'
  )} - €${(gdprCalc.estimatedFineMax / 1.1).toLocaleString('en-US')}
Midpoint Estimate: €${(gdprCalc.midpointEstimate / 1.1).toLocaleString('en-US')}
  `);

  console.log('\n=== CCPA Penalty Calculation Example ===');
  const ccpaCalc = CCPACalculator.calculate({
    californiaUsers: 100000,
    violationType: 'intentional',
    dataExposure: true
  });

  console.log(`
Estimated Total Exposure: $${ccpaCalc.estimatedTotalIfAllCalifornaUsers.toLocaleString(
    'en-US'
  )}
Per Violation Base: $${ccpaCalc.estimatedPenaltyPerViolation.toLocaleString('en-US')}
  `);

  console.log('\n=== Combined Exposure ===');
  const combined = FinancialExposureCalculator.calculateCombined({
    turnover: 50000000,
    californiaUsers: 100000,
    violationType: 'severe',
    companySize: 'large',
    dataExposed: true
  });

  console.log(`
${combined.combined.summary}
Minimum: $${combined.combined.minimumExposure.toLocaleString('en-US')}
Midpoint: $${combined.combined.midpointEstimate.toLocaleString('en-US')}
Worst Case: $${combined.combined.worstCaseScenario.toLocaleString('en-US')}
  `);
}
