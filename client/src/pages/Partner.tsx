"use client";

import PartnerStudioView, {
  type PartnershipCohortOption,
} from "@/components/public/PartnerStudioView";

type PartnerFormProps = {
  cohorts?: PartnershipCohortOption[];
  minContributionMinor?: number;
  currency?: string;
};

export default function PartnerForm({
  cohorts,
  minContributionMinor,
  currency,
}: PartnerFormProps) {
  return (
    <div className="mt-8">
      <PartnerStudioView
        cohorts={cohorts}
        minContributionMinor={minContributionMinor}
        currency={currency}
      />
    </div>
  );
}
