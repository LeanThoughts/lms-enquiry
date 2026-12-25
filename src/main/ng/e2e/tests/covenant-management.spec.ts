import { expect, test } from '@playwright/test';
import { MockApi } from './mock-api';

/** Covenants Management: list with facts, covenant dialog editing in SAP, master list, read-only for display users. */
test.describe('Covenants Management', () => {

    test('shows the covenants of the loan, edits one in the covenant dialog and saves it to SAP', async ({ page }) => {
        const api = new MockApi({ role: 'ZLM023' });
        await api.install(page);
        await page.goto('/covenant-management/loan/L1');

        await expect(page.getByRole('heading', { name: 'Covenants of Loan 0000020000231' })).toBeVisible();
        await expect(page.locator('.cm-facts')).toContainText('Meenakshi Energy Pvt Ltd');
        await expect(page.locator('.cm-facts')).toContainText('Approved');
        await expect(page.locator('.cm-facts')).toContainText('1.00 %');          // penal if all breached (0.5 + 0.5)

        const rows = page.locator('.cv-table tbody tr');
        await expect(rows).toHaveCount(2);
        await expect(rows.first()).toContainText('DSCR');
        await expect(rows.first()).toContainText('≥ greater or equal 1.25 %');   // requirement sentence from SAP display values

        // open the rating covenant in the dialog: rating fields, long text, audit
        await rows.nth(1).click();
        const panel = page.locator('fd-dialog');
        await expect(panel).toContainText('Downgrade of external credit rating');
        await expect(panel.locator('#cv-rating-to')).toBeVisible();                // operator "Between" → from and to
        await expect(panel.locator('#cv-long')).toHaveValue('Line 1\nLine 2');
        await expect(panel).toContainText('SKHAN · 14.12.2026 10:41');

        // change the penal charge and save → PUT /items/C2 with the long remarks
        await panel.locator('#cv-penal').fill('0.75');
        await panel.locator('#cv-long').fill('Rating to stay investment grade.');
        await panel.getByRole('button', { name: 'Save' }).click();
        await expect(panel).toHaveCount(0);                                        // dialog closes on save
        await expect(page.locator('.cm-facts')).toContainText('1.25 %');
        const put = api.sent('PUT', /\/covenants\/items\/C2$/);
        expect(put).toHaveLength(1);
        expect(put[0].body.penalChgPct).toBe(0.75);
        expect(put[0].body.longRemarks).toBe('Rating to stay investment grade.');
        expect(put[0].body.covenantValRatingTo).toBe('BBB');
    });

    test('adds covenants from the master list and deletes ticked ones', async ({ page }) => {
        const api = new MockApi({ role: 'ZLM023' });
        await api.install(page);
        await page.goto('/covenant-management/loan/L1');
        await expect(page.locator('.cv-table tbody tr')).toHaveCount(2);

        await page.getByRole('button', { name: 'Add from Master List' }).click();
        const dialog = page.locator('fd-dialog');
        await expect(dialog).toContainText('Add Covenants from Master List');
        // types already on the loan are hidden by default: only COV013 is left
        await expect(dialog.locator('tbody tr')).toHaveCount(1);
        await dialog.locator('tbody tr').first().click();
        await dialog.getByRole('button', { name: 'Add 1 Covenant' }).click();
        await expect(page.locator('.cv-table tbody tr')).toHaveCount(3);
        expect(api.sent('POST', /from-master-list$/)[0].body.covTypes).toEqual(['COV013']);
        // a single new covenant opens in the dialog for its values
        await expect(page.locator('fd-dialog')).toContainText('Value of loan amount to a single beneficiary');
        await page.locator('fd-dialog').getByRole('button', { name: 'Cancel' }).click();
        await expect(page.locator('fd-dialog')).toHaveCount(0);

        // bulk delete: tick two rows, Delete in the header, confirm
        await page.locator('.cv-table tbody tr').nth(0).locator('input[type=checkbox]').check();
        await page.locator('.cv-table tbody tr').nth(2).locator('input[type=checkbox]').check();
        await page.locator('fd-dynamic-page-header').getByRole('button', { name: 'Delete' }).click();
        await page.locator('fd-dialog').getByRole('button', { name: 'Delete' }).click();
        await expect(page.locator('.cv-table tbody tr')).toHaveCount(1);
        expect(api.sent('DELETE', /\/covenants\/items\//)).toHaveLength(2);
    });

    test('display-only users see no write actions and a read-only dialog', async ({ page }) => {
        const api = new MockApi({ role: 'ZLM001' });
        await api.install(page);
        await page.goto('/covenant-management/loan/L1');
        await expect(page.locator('.cm-facts')).toContainText('Display only');
        await expect(page.getByRole('button', { name: 'Create' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Add from Master List' })).toHaveCount(0);
        await page.locator('.cv-table tbody tr').first().click();
        const dialog = page.locator('fd-dialog');
        await expect(dialog).toContainText('display only');
        await expect(dialog.locator('#cv-penal')).toBeDisabled();
        await expect(dialog.getByRole('button', { name: 'Save' })).toHaveCount(0);
    });

    test('a loan the portal does not know shows the error with a retry', async ({ page }) => {
        const api = new MockApi({ role: 'ZLM023' });
        await api.install(page);
        await page.goto('/covenant-management/loan/L404');
        await expect(page.locator('.cm-empty')).toContainText('could not be read from SAP');
        await expect(page.locator('fd-message-strip')).toContainText('Loan application not found.');
        await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    });
});
