import { expect, Page, test } from '@playwright/test';
import { MockApi } from './mock-api';

/** Loan Contracts: filter bar, slim result table with sorting over all results, detail panel with the stages. */
function loan(id: number, borrower: string | null, cost: number | null, projectType: string) {
    return {
        partner: borrower ? { partyName1: borrower } : null,
        loanApplication: { enquiryNo: { id }, loanEnquiryDate: '2025-01-0' + (id % 9 + 1), functionalStatus: 1,
            functionalStatusDescription: 'Enquiry Stage', busPartnerNumber: '1000' + id, projectName: 'Project ' + id,
            projectLocationState: 'Delhi', loanContractId: '00000100038' + id, projectType, loanClass: '1',
            projectCapacity: id * 10, projectCapacityUnit: 'MW', assistanceType: 'D', projectCost: cost }
    };
}

async function mockLoanContracts(page: Page): Promise<void> {
    const embedded = (name: string, rows: unknown[]) => ({ _embedded: { [name]: rows } });
    await page.route(/\/api\/functionalStatuses/, r => r.fulfill({ json: embedded('functionalStatuses', []) }));
    await page.route(/\/api\/technicalStatus/, r => r.fulfill({ json: [] }));
    await page.route(/\/api\/loanClasses/, r => r.fulfill({ json: embedded('loanClasses', [{ code: '1', value: 'PowerGen-Convl' }]) }));
    await page.route(/\/api\/projectTypes/, r => r.fulfill({ json: embedded('projectTypes',
        [{ code: '05', value: 'Renewable-Solar' }, { code: '01', value: 'Thermal-Coal' }]) }));
    await page.route(/\/api\/financingTypes/, r => r.fulfill({ json: embedded('financingTypes', []) }));
    await page.route(/\/api\/assistanceTypes/, r => r.fulfill({ json: embedded('assistanceTypes', [{ code: 'D', value: 'Debt' }]) }));
    // 12 results: more than one page of 10
    const results = [
        loan(101, 'Sunrise Power', 250.5, '05'), loan(102, 'Bharat Rail', 1200, '01'), loan(103, null, null, '05'),
        ...Array.from({ length: 9 }, (_, i) => loan(110 + i, 'Zeta Infra ' + i, 10 + i, '01'))
    ];
    await page.route(/\/api\/loanApplications\/loanContracts\/search/, r => r.fulfill({ json: results }));
}

test.describe('Loan Contracts List: sorting', () => {

    test('labels are sentence case without (Rs Cr); a header click sorts all results, the third click restores the order', async ({ page }) => {
        const api = new MockApi({ role: 'ZLM023' });
        await api.install(page);
        await mockLoanContracts(page);
        await page.goto('/loan-contract-search');
        await page.locator('#lc-search').fill('a');
        await page.getByRole('button', { name: 'Search', exact: true }).click();
        await expect(page.locator('.lc-results__summary')).toContainText('12 loan contracts found');

        // slim table: the stage-specific columns moved to the detail panel
        await expect(page.locator('.lc-results thead th')).toHaveText(['Enquiry', 'Borrower', 'Project', 'Loan contract',
            'Functional status', 'Capacity', 'Project cost ₹ Cr', 'Open']);
        const firstEnquiry = page.locator('.lc-results tbody tr').first().locator('td').first();
        await expect(firstEnquiry).toContainText('118');                     // default: newest enquiry first

        // project cost ascending over all 12 results (not just the page); the empty cost is last
        const cost = page.locator('th', { hasText: 'Project cost' });
        const costCell = (row: number) => page.locator('.lc-results tbody tr').nth(row).locator('td').nth(6);
        await cost.getByRole('button').click();
        await expect(cost).toHaveAttribute('aria-sort', 'ascending');
        await expect(costCell(0)).toHaveText('10');
        await cost.getByRole('button').click();
        await expect(costCell(0)).toHaveText('1,200');

        // borrower ascending; the result without a borrower goes to the end (page 2)
        await page.locator('th', { hasText: 'Borrower' }).getByRole('button').click();
        await expect(page.locator('.lc-results tbody tr').first()).toContainText('Bharat Rail');
        await page.locator('th', { hasText: 'Borrower' }).getByRole('button').click();
        await page.locator('th', { hasText: 'Borrower' }).getByRole('button').click();
        await expect(page.locator('th', { hasText: 'Borrower' })).not.toHaveAttribute('aria-sort', /.+/);
        await expect(firstEnquiry).toContainText('118');

        // selecting a row opens the detail panel with the loan facts and the stages
        await page.locator('.lc-results tbody tr').first().click();
        const detail = page.locator('app-loan-contract-detail');
        await expect(detail).toContainText('Zeta Infra 8');
        await expect(detail).toContainText('PowerGen-Convl');
        await expect(detail.getByRole('button', { name: 'Open Process Enquiry' })).toBeVisible();
        await detail.getByRole('button', { name: 'Close details' }).click();
        await expect(detail).toHaveCount(0);
    });
});
