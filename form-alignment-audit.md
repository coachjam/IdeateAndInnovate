# Form Alignment Audit: Product Brief vs. Implementation

**Audit Date:** December 9, 2026  
**Product:** IDEATE & INNOVATE (**I&I**) — Organised by **Aurelith**  
**Master Standard:** Product Brief v1.0 (`product brief.md`)  

---

## 1. Executive Summary
This audit evaluates the current implementation of the **Partnership Form** (`client/src/pages/Partner.tsx`) and the **Registration Form** (`client/src/components/programs/RegistrationForm.tsx`) against the explicit requirements in **Product Brief v1.0** (§8 Registration Management & §14 Partnership Management).

While the backend mutations, database models, and end-to-end tests function correctly and pass all 101 unit tests, the public frontend forms require specific structural enhancements to align precisely with the multi-step contribution arrangements, organisation details, and contribution types specified in the Product Brief.

---

## 2. Partnership Form (§14) Audit & Discrepancies

### Product Brief Requirements (§14.2 – §14.3)
1. **Multi-Step & Category Selection**: Applicants must select between **Partner**, **Sponsor**, and **Affiliate** categories and target a specific published cohort.
2. **Contribution Arrangements**: Applicants must be able to choose between three distinct contribution arrangements:
   - **A. Free Collaboration**: Explaining why they want to collaborate, value contributed, expected outcomes, and justification for free status.
   - **B. Monetary Contribution**: Proposing a financial contribution amount (meeting or exceeding the administrator-configured minimum).
   - **C. Asset-Based or In-Kind Contribution**: Describing non-cash support (equipment, venue, materials, technical resources).
3. **Organisation Metadata**: Official brand name, official logo upload/URL, official website/social links, contact person full name, official email, phone/contact info, and organisation description/background.

### Current Frontend Implementation (`Partner.tsx`)
- Uses a single-step form with a simple dropdown of legacy partnership types (`SPEAKING`, `TRAINING`, `SPONSORSHIP`, `COMMUNITY_PARTNERSHIP`, `CONTENT_COLLABORATION`, `TECHNOLOGY_PARTNERSHIP`, `OTHER`).
- Lacks a cohort selector dropdown populated from published cohorts.
- Lacks selection for contribution arrangements (Free vs. Monetary vs. In-Kind) and monetary amount input.
- Lacks structured organisation description and logo/brand upload inputs.

---

## 3. Registration Form (§8) Audit & Discrepancies

### Product Brief Requirements (§8.1)
1. **Configurable Registration Fields**: Full name (First & Last), Email, Phone/WhatsApp, Location, Educational/professional background (Class/level), School, and Cohort-specific questions or consent.
2. **Dynamic Country & Level Selection**: Support multi-country participation (Nigeria, etc.) with localized class/level options.

### Current Frontend Implementation (`RegistrationForm.tsx`)
- Collects First Name, Last Name, Country, WhatsApp Number, Class/Level, School/Organization, and Email.
- Aligns well with general registration needs, but can be further polished to support optional cohort-specific custom questions and clear consent acceptance.

---

## 4. Corrective Action Plan & Implementation Roadmap

To align the forms fully with Product Brief v1.0:
1. **Redesign Partner Form (`Partner.tsx`)**:
   - Introduce a multi-step flow or clean tabbed sections:
     - **Step 1**: Category (Partner, Sponsor, Affiliate) + Proposed Cohort Selector.
     - **Step 2**: Organisation Details (Name, Logo URL/Upload, Website, Contact Person, Email, Phone, Description).
     - **Step 3**: Contribution Arrangement (Free, Monetary with amount input, or In-Kind/Asset-based description).
2. **Upgrade Partnership API & Database Integration**:
   - Ensure `partnershipType` and arrangement metadata (`contributionType`, `proposedAmount`, `inKindDescription`) are fully passed to the backend mutation and stored in `ii.partnership_requests`.

---

*This audit document serves as the normative reference for aligning form UI workflows with Product Brief v1.0.*
