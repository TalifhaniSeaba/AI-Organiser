using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace AIOrganiser.Api;

public sealed class WorkspaceStore(HttpClient httpClient, IConfiguration configuration)
{
    private readonly string? _supabaseUrl = configuration["Supabase:Url"]?.TrimEnd('/');
    private readonly string? _publishableKey = configuration["Supabase:PublishableKey"];

    public bool IsConfigured => !string.IsNullOrWhiteSpace(_supabaseUrl)
        && !string.IsNullOrWhiteSpace(_publishableKey);

    public async Task<string?> GetAuthenticatedUserEmailAsync(string token, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, $"{_supabaseUrl}/auth/v1/user");
        request.Headers.TryAddWithoutValidation("apikey", _publishableKey);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var response = await httpClient.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode) return null;
        using var document = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(cancellationToken), cancellationToken: cancellationToken);
        return document.RootElement.TryGetProperty("email", out var email) ? email.GetString() : null;
    }

    public Task<HttpResponseMessage> ListAsync(string mode, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Get,
            $"workspaces?select=id,user_id,mode,name,progress,created_at,updated_at&mode=eq.{Uri.EscapeDataString(mode)}&order=created_at.asc",
            token, cancellationToken);

    public Task<HttpResponseMessage> GetAsync(Guid id, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Get,
            $"workspaces?select=id,user_id,mode,name,progress,created_at,updated_at&id=eq.{id}",
            token, cancellationToken);

    public Task<HttpResponseMessage> CreateAsync(string mode, string name, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Post, "workspaces?select=id,user_id,mode,name,progress,created_at,updated_at",
            token, cancellationToken, new { mode, name }, "return=representation");

    public Task<HttpResponseMessage> SaveProgressAsync(Guid id, JsonElement progress, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Patch, $"workspaces?id=eq.{id}", token, cancellationToken,
            new { progress }, "return=representation");

    public Task<HttpResponseMessage> DeleteAsync(Guid id, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Delete, $"workspaces?id=eq.{id}", token, cancellationToken);

    public Task<HttpResponseMessage> ListNotesAsync(Guid workspaceId, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Get,
            $"workspace_notes?select=id,workspace_id,title,content,source_type,source_file_name,created_at,updated_at&workspace_id=eq.{workspaceId}&order=updated_at.desc",
            token, cancellationToken);

    public Task<HttpResponseMessage> GetNotesAsync(
        Guid workspaceId,
        IReadOnlyCollection<Guid> noteIds,
        string token,
        CancellationToken cancellationToken)
    {
        var ids = string.Join(',', noteIds.Select(id => id.ToString()));
        return SendAsync(HttpMethod.Get,
            $"workspace_notes?select=id,workspace_id,title,content,source_type,source_file_name,created_at,updated_at&workspace_id=eq.{workspaceId}&id=in.({ids})&order=created_at.asc",
            token, cancellationToken);
    }

    public Task<HttpResponseMessage> CreateNoteAsync(
        Guid workspaceId,
        string title,
        string content,
        string sourceType,
        string? sourceFileName,
        string token,
        CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Post,
            "workspace_notes?select=id,workspace_id,title,content,source_type,source_file_name,created_at,updated_at",
            token, cancellationToken,
            new { workspace_id = workspaceId, title, content, source_type = sourceType, source_file_name = sourceFileName },
            "return=representation");

    public Task<HttpResponseMessage> UpdateNoteAsync(
        Guid id,
        string title,
        string content,
        string token,
        CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Patch,
            $"workspace_notes?id=eq.{id}&select=id,workspace_id,title,content,source_type,source_file_name,created_at,updated_at",
            token, cancellationToken, new { title, content }, "return=representation");

    public Task<HttpResponseMessage> DeleteNoteAsync(Guid id, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Delete, $"workspace_notes?id=eq.{id}", token, cancellationToken);

    public Task<HttpResponseMessage> ListTasksAsync(Guid workspaceId, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Get,
            $"workspace_tasks?select=id,workspace_id,title,details,action_items,issued_at,deadline_date,priority,progress,completed,created_at,updated_at&workspace_id=eq.{workspaceId}&order=deadline_date.asc,created_at.desc",
            token, cancellationToken);

    public Task<HttpResponseMessage> CreateTaskAsync(Guid workspaceId, string title, string details, string actionItems,
        DateOnly deadlineDate, string priority, int progress, string recipientEmail, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Post,
            "workspace_tasks?select=id,workspace_id,title,details,action_items,issued_at,deadline_date,priority,progress,completed,created_at,updated_at",
            token, cancellationToken,
            new { workspace_id = workspaceId, title, details, action_items = actionItems, deadline_date = deadlineDate,
                priority, progress, recipient_email = recipientEmail }, "return=representation");

    public Task<HttpResponseMessage> UpdateTaskAsync(Guid id, string title, string details, string actionItems,
        DateOnly deadlineDate, string priority, int progress, bool completed, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Patch,
            $"workspace_tasks?id=eq.{id}&select=id,workspace_id,title,details,action_items,issued_at,deadline_date,priority,progress,completed,created_at,updated_at",
            token, cancellationToken, new { title, details, action_items = actionItems, deadline_date = deadlineDate,
                priority, progress, completed, reminder_sent_at = (DateTimeOffset?)null }, "return=representation");

    public Task<HttpResponseMessage> DeleteTaskAsync(Guid id, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Delete, $"workspace_tasks?id=eq.{id}", token, cancellationToken);

    public Task<HttpResponseMessage> ListScheduleItemsAsync(Guid workspaceId, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Get,
            $"workspace_schedule_items?select=id,workspace_id,title,details,weekday,start_time,end_time,location,created_at,updated_at&workspace_id=eq.{workspaceId}&order=weekday.asc,start_time.asc",
            token, cancellationToken);

    public Task<HttpResponseMessage> CreateScheduleItemAsync(Guid workspaceId, string title, string details,
        int weekday, TimeOnly startTime, TimeOnly endTime, string location, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Post,
            "workspace_schedule_items?select=id,workspace_id,title,details,weekday,start_time,end_time,location,created_at,updated_at",
            token, cancellationToken,
            new { workspace_id = workspaceId, title, details, weekday, start_time = startTime, end_time = endTime, location },
            "return=representation");

    public Task<HttpResponseMessage> UpdateScheduleItemAsync(Guid id, string title, string details,
        int weekday, TimeOnly startTime, TimeOnly endTime, string location, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Patch,
            $"workspace_schedule_items?id=eq.{id}&select=id,workspace_id,title,details,weekday,start_time,end_time,location,created_at,updated_at",
            token, cancellationToken,
            new { title, details, weekday, start_time = startTime, end_time = endTime, location }, "return=representation");

    public Task<HttpResponseMessage> DeleteScheduleItemAsync(Guid id, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Delete, $"workspace_schedule_items?id=eq.{id}", token, cancellationToken);

    public Task<HttpResponseMessage> ListMeetingsAsync(Guid workspaceId, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Get, $"workspace_meetings?select=id,workspace_id,title,attendee_name,attendee_email,starts_at,ends_at,google_meet_url,agenda,minutes,summary,action_items,created_at,updated_at&workspace_id=eq.{workspaceId}&order=starts_at.asc", token, cancellationToken);

    public Task<HttpResponseMessage> CreateMeetingAsync(Guid workspaceId, MeetingFields meeting, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Post, "workspace_meetings?select=id,workspace_id,title,attendee_name,attendee_email,starts_at,ends_at,google_meet_url,agenda,minutes,summary,action_items,created_at,updated_at", token, cancellationToken,
            new { workspace_id = workspaceId, title = meeting.Title, attendee_name = meeting.AttendeeName, attendee_email = meeting.AttendeeEmail, starts_at = meeting.StartsAt, ends_at = meeting.EndsAt, google_meet_url = meeting.GoogleMeetUrl, agenda = meeting.Agenda, minutes = meeting.Minutes }, "return=representation");

    public Task<HttpResponseMessage> UpdateMeetingAsync(Guid id, MeetingFields meeting, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Patch, $"workspace_meetings?id=eq.{id}&select=id,workspace_id,title,attendee_name,attendee_email,starts_at,ends_at,google_meet_url,agenda,minutes,summary,action_items,created_at,updated_at", token, cancellationToken,
            new { title = meeting.Title, attendee_name = meeting.AttendeeName, attendee_email = meeting.AttendeeEmail, starts_at = meeting.StartsAt, ends_at = meeting.EndsAt, google_meet_url = meeting.GoogleMeetUrl, agenda = meeting.Agenda, minutes = meeting.Minutes }, "return=representation");

    public Task<HttpResponseMessage> UpdateMeetingAnalysisAsync(Guid id, string summary, JsonElement actionItems, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Patch, $"workspace_meetings?id=eq.{id}&select=id,workspace_id,title,attendee_name,attendee_email,starts_at,ends_at,google_meet_url,agenda,minutes,summary,action_items,created_at,updated_at", token, cancellationToken,
            new { summary, action_items = actionItems }, "return=representation");

    public Task<HttpResponseMessage> DeleteMeetingAsync(Guid id, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Delete, $"workspace_meetings?id=eq.{id}", token, cancellationToken);

    private async Task<HttpResponseMessage> SendAsync(
        HttpMethod method,
        string path,
        string token,
        CancellationToken cancellationToken,
        object? body = null,
        string? prefer = null)
    {
        if (!IsConfigured)
        {
            throw new InvalidOperationException("Supabase is not configured for the API.");
        }

        using var request = new HttpRequestMessage(method, $"{_supabaseUrl}/rest/v1/{path}");
        request.Headers.TryAddWithoutValidation("apikey", _publishableKey);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (prefer is not null)
        {
            request.Headers.TryAddWithoutValidation("Prefer", prefer);
        }
        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        return await httpClient.SendAsync(request, cancellationToken);
    }
}
