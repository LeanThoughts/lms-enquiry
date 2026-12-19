import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, Resolve, RouterStateSnapshot } from '@angular/router';
import { BehaviorSubject, forkJoin, Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { statesOfIndia } from '../../app.constants';

export interface RecentlyViewedLoanContract {
    enquiryNo: number;
    loanContractId: string;
    projectName: string;
    borrowerName: string;
    functionalStatus: number;
    functionalStatusDescription: string;
    viewedOn: string;
}

const RECENTLY_VIEWED_STORAGE_KEY = 'loanContracts.recentlyViewed';
const RECENTLY_VIEWED_LIMIT = 8;

@Injectable({
  providedIn: 'root'
})
export class LoanContractSearchService implements Resolve<any> {

    selectedEnquiry$: BehaviorSubject<any> = new BehaviorSubject<any>(null);

    // Search form value of the last search that returned results, restored when returning to /loan-contract-search
    searchFormValue: any = null;

    // Results of that search: shown again (with the selected loan) when a stage page's Back returns to the list
    lastResults: any[] | null = null;

    // Run the search with searchFormValue as soon as /loan-contract-search opens (set when navigating from the homepage)
    runSearchOnLoad = false;

    /**
     * Constructor
     */
    constructor(private http: HttpClient) {         
    }

    /**
     * Resolve
     */
    resolve(route: ActivatedRouteSnapshot, state: RouterStateSnapshot) {
        return forkJoin({
            functionalStatuses: this.getFunctionalStatuses(), // get functional statuses
            technicalStatuses: this.getTechnicalStatuses(), // get technical statuses
            loanClasses: this.getLoanClasses(), // get loan classes
            projectTypes: this.getProjectTypes(), // get project types
            financingTypes: this.getFinancingTypes(), // get financing types
            assistanceTypes: this.getAssistanceTypes(), // get assistance types
            products: this.getProducts() // get product types
        });
    }

    /**
     * Get functional statuses
     */
    getFunctionalStatuses(removeEmbedded?: boolean): Observable<any> {
        if (removeEmbedded) {
            return new Observable((observer) => {
                this.http.get(environment.primaryApiHost + '/functionalStatuses?sort=value&size=200').subscribe({
                    next: (response: any) => {
                        observer.next(response._embedded.functionalStatuses);
                        observer.complete();
                    },
                    error: (error: any) => {
                        observer.next([]);
                        observer.complete();
                    }
                });
            });    
        }
        return this.http.get(environment.primaryApiHost + '/functionalStatuses?sort=value&size=200');
    }

    /** Product types (code + name), for the Product Type search filter */
    getProducts(): Observable<any> {
        return this.http.get(environment.primaryApiHost + '/products?sort=code&size=200').pipe(
            catchError(() => of({ _embedded: { products: [] } })));
    }

    /**
     * Get technical statuses
     */
    getTechnicalStatuses(removeEmbedded?: boolean): Observable<any> {
        if (removeEmbedded) {
            return new Observable((observer) => {
                this.http.get(environment.primaryApiHost + '/technicalStatus').subscribe({
                    next: (response: any) => {
                        const technicalStatuses = response._embedded.technicalStatuses.sort((a: any, b: any) => a.description.localeCompare(b.description));
                        observer.next(technicalStatuses);
                        observer.complete();
                    },
                    error: (error: any) => {
                        observer.next([]);
                        observer.complete();
                    }
                });
            });    
        }
        return this.http.get(environment.primaryApiHost + '/technicalStatus');
    }

    /**
     * Get loan classes
     */
    getLoanClasses(removeEmbedded?: boolean): Observable<any> {
        if (removeEmbedded) {
            return new Observable((observer) => {
                this.http.get(environment.primaryApiHost + '/loanClasses?sort=value&size=200').subscribe({
                    next: (response: any) => {
                        observer.next(response._embedded.loanClasses);
                        observer.complete();
                    },
                    error: (error: any) => {
                        observer.next([]);
                        observer.complete();
                    }
                });
            });    
        }
        return this.http.get(environment.primaryApiHost + '/loanClasses?sort=value&size=200');
    }

    /**
     * Get project types
     */
    getProjectTypes(removeEmbedded?: boolean): Observable<any> {
        if (removeEmbedded) {
            return new Observable((observer) => {
                this.http.get(environment.primaryApiHost + '/projectTypes?sort=value&size=200').subscribe({
                    next: (response: any) => {
                        observer.next(response._embedded.projectTypes);
                        observer.complete();
                    },
                    error: (error: any) => {
                        observer.next([]);
                        observer.complete();
                    }
                });
            });    
        }
        return this.http.get(environment.primaryApiHost + '/projectTypes?sort=value&size=200');
    }

    /**
     * Get financing types
     */
    getFinancingTypes(removeEmbedded?: boolean): Observable<any> {
        if (removeEmbedded) {
            return new Observable((observer) => {
                this.http.get(environment.primaryApiHost + '/financingTypes?sort=value&size=100').subscribe({
                    next: (response: any) => {
                        observer.next(response._embedded.financingTypes);
                        observer.complete();
                    },
                    error: (error: any) => {
                        observer.next([]);
                        observer.complete();
                    }
                });
            });    
        }
        return this.http.get(environment.primaryApiHost + '/financingTypes?sort=value&size=100');
    }

    /**
     * Get assistance types
     */
    getAssistanceTypes(removeEmbedded?: boolean): Observable<any> {
        if (removeEmbedded) {
            return new Observable((observer) => {
                this.http.get(environment.primaryApiHost + '/assistanceTypes?sort=value&size=100').subscribe({
                    next: (response: any) => {
                        observer.next(response._embedded.assistanceTypes);
                        observer.complete();
                    },
                    error: (error: any) => {
                        observer.next([]);
                        observer.complete();
                    }
                });
            });    
        }
        return this.http.get(environment.primaryApiHost + '/assistanceTypes?sort=value&size=100');
    }

    /**
     * Get states
     */
    getStates(): Observable<any> {
        const states = statesOfIndia.sort((a: any, b: any) => a.value.localeCompare(b.value));
        return of(states);
    }

    /**
     * Get loan types
     */
    public getLoanTypes(removeEmbedded?: boolean): Observable<any> {
        if (removeEmbedded) {
            return new Observable((observer) => {
                this.http.get(environment.primaryApiHost + '/loanTypes?sort=code&size=500').subscribe({
                    next: (response: any) => {
                        observer.next(response._embedded.loanTypes);
                        observer.complete();
                    }
                });
            });
        }
        return this.http.get(environment.primaryApiHost + '/loanTypes?sort=code&size=500');
    }

    /**
     * Get project type core sectors
     */
    public getProjectTypeCoreSectors(removeEmbedded?: boolean): Observable<any> {
        if (removeEmbedded) {
            return new Observable((observer) => {
                this.http.get(environment.primaryApiHost + '/projectTypeCoreSectors?sort=code&size=500').subscribe({
                    next: (response: any) => {
                        observer.next(response._embedded.projectTypeCoreSectors);
                        observer.complete();
                    }
                });
            });
        }
        return this.http.get(environment.primaryApiHost + '/projectTypeCoreSectors?sort=code&size=500');
    }

    /**
     * Get purpose of loans
     */
    public getPurposeOfLoans(removeEmbedded?: boolean): Observable<any> {
        if (removeEmbedded) {
            return new Observable((observer) => {
                this.http.get(environment.primaryApiHost + '/purposeOfLoans?sort=code&size=500').subscribe({
                    next: (response: any) => {
                        observer.next(response._embedded.purposeOfLoans);
                        observer.complete();
                    }
                });
            });
        }
        return this.http.get(environment.primaryApiHost + '/purposeOfLoans?sort=code&size=500');
    }

    /**
     * Get project capacity units
     */
    public getProjectCapacityUnits(): Observable<any> {
        return new Observable((observer) => {
            this.http.get(environment.primaryApiHost + '/unitOfMeasures').subscribe({
                next: (response: any) => {
                    observer.next(response._embedded.unitOfMeasures);
                    observer.complete();
                }
            });
        });
    }

    /**
     * Get duration units
     */
    public getDurationUnits(): Observable<any> {
        const durationUnits = [
            { code: '1', description: 'Days' },
            { code: '2', description: 'Weeks' },
            { code: '3', description: 'Months' },
            { code: '4', description: 'Years' }
        ];
        return of(durationUnits);
    }

    /**
     * Search loan contracts
     */
    public searchLoanContracts(searchParameters: any): Observable<any> {
        return this.http.put<any>(environment.primaryApiHost + '/loanApplications/loanContracts/search', searchParameters);
    }

    /**
     * Get the loan contracts recently selected in the search list, most recent first
     */
    public getRecentlyViewed(): RecentlyViewedLoanContract[] {
        try {
            const recentlyViewed = JSON.parse(localStorage.getItem(RECENTLY_VIEWED_STORAGE_KEY) || '[]');
            return Array.isArray(recentlyViewed) ? recentlyViewed : [];
        }
        catch {
            return [];
        }
    }

    /**
     * Remember a loan contract selected in the search list
     */
    public addRecentlyViewed(enquiry: any): void {
        const loanApplication = enquiry?.loanApplication;
        const enquiryNo = loanApplication?.enquiryNo?.id;
        if (!enquiryNo) {
            return;
        }
        const recentlyViewed: RecentlyViewedLoanContract = {
            enquiryNo,
            loanContractId: loanApplication.loanContractId,
            projectName: loanApplication.projectName,
            borrowerName: enquiry.partner?.partyName1,
            functionalStatus: loanApplication.functionalStatus,
            functionalStatusDescription: loanApplication.functionalStatusDescription,
            viewedOn: new Date().toISOString()
        };
        const others = this.getRecentlyViewed().filter(item => item.enquiryNo !== enquiryNo);
        localStorage.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify([recentlyViewed, ...others].slice(0, RECENTLY_VIEWED_LIMIT)));
    }
}
