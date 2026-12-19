import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { shareReplay, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { skipBusyIndicator } from '../../busy-indicator.service';
import {
    CovenantAccess,
    CovenantDomain,
    CovenantHeader,
    CovenantItem,
    CovenantPage,
    CovenantType,
    CovenantValue
} from './covenant.model';

/**
 * HTTP access to /api/covenants. Covenant types and value lists change rarely and are cached for the session
 * (the server caches them too); everything else goes to SAP on every call.
 */
@Injectable({ providedIn: 'root' })
export class CovenantService {

    private readonly baseUrl = environment.primaryApiHost + '/covenants';

    private access$?: Observable<CovenantAccess>;
    private types$?: Observable<CovenantType[]>;
    private readonly values = new Map<string, Observable<CovenantValue[]>>();

    constructor(private http: HttpClient) {
    }

    getAccess(): Observable<CovenantAccess> {
        if (!this.access$) {
            this.access$ = this.http.get<CovenantAccess>(this.baseUrl + '/access', { context: skipBusyIndicator() })
                .pipe(shareReplay(1));
        }
        return this.access$;
    }

    /** Header + covenants of the loan application (resolves the SAP contract number on the server) */
    getPageByLoanApplication(loanApplicationId: string): Observable<CovenantPage> {
        return this.http.get<CovenantPage>(`${this.baseUrl}/loan-applications/${loanApplicationId}`,
            { context: skipBusyIndicator() });
    }

    getPage(ranl: string): Observable<CovenantPage> {
        return this.http.get<CovenantPage>(`${this.baseUrl}/loans/${encodeURIComponent(ranl)}`, { context: skipBusyIndicator() });
    }

    getTypes(): Observable<CovenantType[]> {
        if (!this.types$) {
            this.types$ = this.http.get<CovenantType[]>(this.baseUrl + '/types', { context: skipBusyIndicator() })
                .pipe(shareReplay(1));
        }
        return this.types$;
    }

    getValues(domain: CovenantDomain | string): Observable<CovenantValue[]> {
        let cached = this.values.get(domain);
        if (!cached) {
            cached = this.http.get<CovenantValue[]>(`${this.baseUrl}/values/${domain}`, { context: skipBusyIndicator() })
                .pipe(shareReplay(1));
            this.values.set(domain, cached);
        }
        return cached;
    }

    createItem(ranl: string, item: CovenantItem): Observable<CovenantItem> {
        return this.http.post<CovenantItem>(`${this.baseUrl}/loans/${encodeURIComponent(ranl)}/items`, item);
    }

    addFromMasterList(ranl: string, covTypes: string[]): Observable<CovenantItem[]> {
        return this.http.post<CovenantItem[]>(`${this.baseUrl}/loans/${encodeURIComponent(ranl)}/from-master-list`, { covTypes });
    }

    updateItem(covId: string, item: CovenantItem): Observable<CovenantItem> {
        return this.http.put<CovenantItem>(`${this.baseUrl}/items/${encodeURIComponent(covId)}`, item);
    }

    deleteItem(covId: string): Observable<void> {
        return this.http.delete<void>(`${this.baseUrl}/items/${encodeURIComponent(covId)}`);
    }

    updateMaxPenalCharge(ranl: string, maxPenalChgPct: number | null): Observable<CovenantHeader> {
        return this.http.put<CovenantHeader>(`${this.baseUrl}/loans/${encodeURIComponent(ranl)}/max-penal-charge`, { maxPenalChgPct });
    }

    /** Drops the cached master data (after SAP customizing changed) */
    clearCaches(): Observable<void> {
        this.types$ = undefined;
        this.values.clear();
        return of(undefined).pipe(tap(() => undefined));
    }
}
