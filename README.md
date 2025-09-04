# 🌟 GiveClear: Blockchain-Powered Giving

Welcome to **GiveClear**, a revolutionary Web3 platform that brings unparalleled transparency and trust to charitable donations! Built on the Stacks blockchain using Clarity smart contracts, this project tackles the real-world problem of donor skepticism in traditional charity systems. Donors often lack visibility into how funds are used, leading to mistrust and reduced contributions. GiveClear enables real-time audits, immutable tracking of fund flows, and verifiable impact metrics (e.g., lives saved, meals provided, or trees planted), fostering donor confidence and boosting global charitable giving.

## ✨ Features

🔍 Real-time fund tracking and audits for every donation  
💰 Secure, tokenized donations with automated disbursement  
📊 Verifiable impact metrics displayed on-chain (e.g., "X lives saved" backed by oracle data)  
🤝 Donor rewards system to incentivize contributions  
🛡️ Immutable audit logs to prevent fraud  
📈 Campaign management with goal tracking and automatic refunds if goals aren't met  
✅ Third-party verification for impact claims  
🚀 Governance for community-driven platform improvements  

## 🛠 How It Works

GiveClear leverages 8 Clarity smart contracts to ensure decentralization, security, and transparency. All interactions are on-chain, allowing anyone to audit the system in real-time via blockchain explorers.

### Key Smart Contracts
1. **CampaignFactory.clar**: Deploys new donation campaigns. Handles campaign creation with parameters like goal amount, deadline, and impact categories.  
2. **Campaign.clar**: Manages individual campaigns. Tracks donations, checks if goals are met, and triggers refunds or disbursements. Includes functions for donors to contribute STX or tokens.  
3. **DonationToken.clar** (SIP-10 compliant): A fungible token for donations, allowing easy transfer and tracking. Donors receive tokens representing their contribution for reward claims.  
4. **AuditLogger.clar**: Logs all transactions immutably (e.g., donations, disbursements, impact updates). Provides query functions for real-time audits.  
5. **ImpactMetrics.clar**: Stores and updates verifiable metrics (e.g., "lives saved"). Integrates with oracles for off-chain data verification.  
6. **VerificationOracle.clar**: Acts as a bridge for external verifiers (e.g., NGOs) to submit signed impact data, ensuring metrics are trustworthy.  
7. **DonorRewards.clar**: Distributes rewards (e.g., NFTs or bonus tokens) to donors based on contribution size and campaign success.  
8. **FundDisburser.clar**: Controls fund release to beneficiaries only after impact milestones are verified, with multi-sig-like approvals.

**For Donors**  
- Browse active campaigns via the dApp interface.  
- Donate STX or DonationTokens by calling the `donate` function on a Campaign contract.  
- View real-time impact (e.g., "Your donation helped save 5 lives") through ImpactMetrics queries.  
- Claim rewards from DonorRewards if the campaign succeeds.  
- Audit any transaction via AuditLogger for full transparency.

**For Campaign Creators (e.g., Charities)**  
- Use CampaignFactory to launch a new campaign with a goal and description.  
- Submit impact updates via VerificationOracle, backed by real-world evidence.  
- Funds are disbursed automatically via FundDisburser once metrics are verified.  
- All actions are logged in AuditLogger for donor trust.

**For Verifiers/Auditors**  
- Query AuditLogger or ImpactMetrics for any campaign's history.  
- Use VerificationOracle to confirm or challenge impact claims.  
- Anyone can view on-chain data to perform independent audits.

That's it! Donations become transparent, impactful, and rewarding with GiveClear, solving trust issues in philanthropy while empowering global good. Get started by deploying the contracts on Stacks testnet and building a frontend dApp.