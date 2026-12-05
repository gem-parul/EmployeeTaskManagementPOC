import { TestBed } from '@angular/core/testing';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { WorkApiService } from './work-api.service';
import { UserRecord } from './work.models';

describe('WorkApiService', () => {
  let api: WorkApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(WorkApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('unwraps paginated user results and forwards supported query parameters', () => {
    const user: UserRecord = {
      _id: 'user-id',
      fullName: 'Alex Employee',
      email: 'alex@example.test',
      role: 'Employee',
      roles: ['Employee'],
      departmentId: null,
      status: 'Active',
    };
    let response: UserRecord[] = [];

    api.users({ limit: 50, search: 'Alex' }).subscribe((result) => {
      response = result.items;
    });

    const request = http.expectOne(
      'http://localhost:3000/api/v1/users?limit=50&search=Alex',
    );
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, data: { items: [user], page: 1, limit: 50, total: 1 } });
    expect(response).toEqual([user]);
  });

  it('updates task status through the dedicated workflow endpoint', () => {
    let updatedStatus = '';

    api.updateTaskStatus('task-id', 'In Progress').subscribe((task) => {
      updatedStatus = task.status;
    });

    const request = http.expectOne('http://localhost:3000/api/v1/tasks/task-id/status');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ status: 'In Progress' });
    request.flush({ success: true, data: { _id: 'task-id', status: 'In Progress' } });
    expect(updatedStatus).toBe('In Progress');
  });
});
