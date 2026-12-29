using AIOrganiser.Api;
using Microsoft.AspNetCore.Http.Features;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;

LocalEnvironmentFile.LoadRepositoryEnvironmentFile();
var builder = WebApplication.CreateBuilder(args);
const long MaximumUploadBatchBytes = 65 * 1024 * 1024;
builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = MaximumUploadBatchBytes);
builder.Services.Configure<FormOptions>(options => options.MultipartBodyLengthLimit = MaximumUploadBatchBytes);

if (string.IsNullOrWhiteSpace(builder.Configuration["urls"]))
{
    builder.WebHost.UseUrls("http://0.0.0.0:8080");
}

var allowedOrigins = builder.Configuration["AllowedOrigins"]?
    .Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
    ?? ["http://localhost:3000"];

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod());
});
builder.Services.AddHttpClient<WorkspaceStore>();
builder.Services.AddHttpClient<GeminiNotesAssistant>(client => client.Timeout = TimeSpan.FromMinutes(3));
builder.Services.AddHttpClient();
builder.Services.AddHostedService<TaskReminderWorker>();
builder.Services.AddSingleton<DocumentTextExtractor>();

var app = builder.Build();
app.UseCors();

app.MapGet("/health", (WorkspaceStore store, GeminiNotesAssistant assistant, DocumentTextExtractor extractor) => Results.Ok(new
{
    status = "healthy",
    service = "ai-organiser-api",
    supabaseConfigured = store.IsConfigured,
    geminiConfigured = assistant.IsConfigured,
    missingDocumentTools = extractor.GetMissingTools()
}));

app.MapGet("/api/workspaces", async (
    HttpContext context,
    string mode,
    WorkspaceStore store,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    if (mode is not ("school" or "work")) return Results.BadRequest("Mode must be school or work.");
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    using var response = await store.ListAsync(mode, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapPost("/api/workspaces", async (
    HttpContext context,
    CreateWorkspaceRequest request,
    WorkspaceStore store,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    if (request.Mode is not ("school" or "work")) return Results.BadRequest("Mode must be school or work.");
    if (string.IsNullOrWhiteSpace(request.Name)) return Results.BadRequest("Workspace name is required.");
    var name = request.Name.Trim();
    if (name.Length is < 1 or > 80) return Results.BadRequest("Workspace names must be between 1 and 80 characters.");
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    using var response = await store.CreateAsync(request.Mode, name, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapGet("/api/workspaces/{id:guid}", async (
    HttpContext context,
    Guid id,
    WorkspaceStore store,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    using var response = await store.GetAsync(id, token, cancellationToken);
    if (!response.IsSuccessStatusCode) return await ForwardResponse(response);
    var body = await response.Content.ReadFromJsonAsync<JsonElement[]>(cancellationToken);
    return body is { Length: > 0 }
        ? Results.Json(body[0])
        : Results.NotFound();
});

app.MapPatch("/api/workspaces/{id:guid}/progress", async (
    HttpContext context,
    Guid id,
    SaveProgressRequest request,
    WorkspaceStore store,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    if (request.Progress.ValueKind is not JsonValueKind.Object)
        return Results.BadRequest("Progress must be a JSON object.");
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    using var response = await store.SaveProgressAsync(id, request.Progress, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapGet("/api/workspaces/{id:guid}/notes", async (
    HttpContext context,
    Guid id,
    WorkspaceStore store,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    using var response = await store.ListNotesAsync(id, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapGet("/api/workspaces/{id:guid}/meetings", async (HttpContext context, Guid id, WorkspaceStore store, CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();
    using var response = await store.ListMeetingsAsync(id, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapPost("/api/workspaces/{id:guid}/meetings", async (HttpContext context, Guid id, SaveMeetingRequest request, WorkspaceStore store, CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    if (!TryValidateMeeting(request, out var meeting, out var error)) return Results.BadRequest(error);
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();
    using var response = await store.CreateMeetingAsync(id, meeting, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapPatch("/api/meetings/{id:guid}", async (HttpContext context, Guid id, SaveMeetingRequest request, WorkspaceStore store, CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    if (!TryValidateMeeting(request, out var meeting, out var error)) return Results.BadRequest(error);
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();
    using var response = await store.UpdateMeetingAsync(id, meeting, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapDelete("/api/meetings/{id:guid}", async (HttpContext context, Guid id, WorkspaceStore store, CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();
    using var response = await store.DeleteMeetingAsync(id, token, cancellationToken);
    return response.IsSuccessStatusCode ? Results.NoContent() : await ForwardResponse(response);
});

app.MapPost("/api/meetings/{id:guid}/analyze", async (HttpContext context, Guid id, AnalyzeMeetingRequest request, WorkspaceStore store, GeminiNotesAssistant assistant, CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    if (string.IsNullOrWhiteSpace(request.Minutes) || request.Minutes.Length > 30_000) return Results.BadRequest("Add meeting notes of 30,000 characters or fewer.");
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();
    MeetingNotesResult result;
    try { result = await assistant.MakeSenseOfMeetingNotesAsync(request.Minutes, cancellationToken); }
    catch (GeminiAssistantException exception) { return Results.Problem(exception.Message, statusCode: (int)exception.StatusCode); }
    var actionItems = JsonSerializer.SerializeToElement(result.ActionItems ?? []);
    using var response = await store.UpdateMeetingAnalysisAsync(id, result.Summary, actionItems, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapGet("/api/workspaces/{id:guid}/tasks", async (
    HttpContext context, Guid id, WorkspaceStore store, CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();
    using var response = await store.ListTasksAsync(id, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapPost("/api/workspaces/{id:guid}/tasks", async (
    HttpContext context, Guid id, SaveTaskRequest request, WorkspaceStore store, CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var priority = request.Priority ?? "medium";
    var validation = ValidateTask(request.Title, request.Details, request.ActionItems, request.DeadlineDate, priority, request.Progress);
    if (validation is not null) return Results.BadRequest(validation);
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();
    var email = await store.GetAuthenticatedUserEmailAsync(token, cancellationToken);
    if (string.IsNullOrWhiteSpace(email)) return Results.Problem("Could not read the email on your account.", statusCode: 502);
    using var response = await store.CreateTaskAsync(id, request.Title!.Trim(), request.Details ?? "",
        request.ActionItems ?? "", request.DeadlineDate!.Value, priority, request.Progress, email, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapPatch("/api/tasks/{id:guid}", async (
    HttpContext context, Guid id, SaveTaskRequest request, WorkspaceStore store, CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var priority = request.Priority ?? "medium";
    var validation = ValidateTask(request.Title, request.Details, request.ActionItems, request.DeadlineDate, priority, request.Progress);
    if (validation is not null) return Results.BadRequest(validation);
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();
    using var response = await store.UpdateTaskAsync(id, request.Title!.Trim(), request.Details ?? "",
        request.ActionItems ?? "", request.DeadlineDate!.Value, priority, request.Progress, request.Completed, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapDelete("/api/tasks/{id:guid}", async (
    HttpContext context, Guid id, WorkspaceStore store, CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();
    using var response = await store.DeleteTaskAsync(id, token, cancellationToken);
    return response.IsSuccessStatusCode ? Results.NoContent() : await ForwardResponse(response);
});

app.MapGet("/api/workspaces/{id:guid}/schedule", async (
    HttpContext context, Guid id, WorkspaceStore store, CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();
    using var response = await store.ListScheduleItemsAsync(id, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapPost("/api/workspaces/{id:guid}/schedule", async (
    HttpContext context, Guid id, SaveScheduleItemRequest request, WorkspaceStore store, CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    if (!TryValidateScheduleItem(request, out var startTime, out var endTime, out var validation)) return Results.BadRequest(validation);
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();
    using var response = await store.CreateScheduleItemAsync(id, request.Title!.Trim(), request.Details ?? "",
        request.Weekday, startTime, endTime, request.Location ?? "", token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapPatch("/api/schedule/{id:guid}", async (
    HttpContext context, Guid id, SaveScheduleItemRequest request, WorkspaceStore store, CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    if (!TryValidateScheduleItem(request, out var startTime, out var endTime, out var validation)) return Results.BadRequest(validation);
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();
    using var response = await store.UpdateScheduleItemAsync(id, request.Title!.Trim(), request.Details ?? "",
        request.Weekday, startTime, endTime, request.Location ?? "", token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapDelete("/api/schedule/{id:guid}", async (
    HttpContext context, Guid id, WorkspaceStore store, CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();
    using var response = await store.DeleteScheduleItemAsync(id, token, cancellationToken);
    return response.IsSuccessStatusCode ? Results.NoContent() : await ForwardResponse(response);
});

app.MapPost("/api/workspaces/{id:guid}/notes", async (
    HttpContext context,
    Guid id,
    SaveNoteRequest request,
    WorkspaceStore store,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var validationMessage = ValidateNote(request.Title, request.Content);
    if (validationMessage is not null) return Results.BadRequest(validationMessage);
    if (request.SourceType is not ("typed" or "pdf" or "image" or "voice"))
        return Results.BadRequest("Note source must be typed, pdf, image, or voice.");
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    var sourceFileName = request.SourceFileName is null ? null : Path.GetFileName(request.SourceFileName);
    if (sourceFileName?.Length > 255) sourceFileName = sourceFileName[..255];
    using var response = await store.CreateNoteAsync(
        id, request.Title!.Trim(), request.Content!, request.SourceType!,
        sourceFileName, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapPatch("/api/notes/{id:guid}", async (
    HttpContext context,
    Guid id,
    UpdateNoteRequest request,
    WorkspaceStore store,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var validationMessage = ValidateNote(request.Title, request.Content);
    if (validationMessage is not null) return Results.BadRequest(validationMessage);
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    using var response = await store.UpdateNoteAsync(id, request.Title!.Trim(), request.Content!, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapDelete("/api/notes/{id:guid}", async (
    HttpContext context,
    Guid id,
    WorkspaceStore store,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    using var response = await store.DeleteNoteAsync(id, token, cancellationToken);
    return response.IsSuccessStatusCode ? Results.NoContent() : await ForwardResponse(response);
});

app.MapPost("/api/documents/extract", async (
    HttpRequest request,
    HttpContext context,
    WorkspaceStore store,
    DocumentTextExtractor extractor,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    if (GetBearerToken(context) is null) return Results.Unauthorized();
    if (!request.HasFormContentType) return Results.BadRequest("Upload a PDF or image file.");
    var form = await request.ReadFormAsync(cancellationToken);
    if (!Guid.TryParse(form["workspaceId"], out var workspaceId))
        return Results.BadRequest("Choose a workspace before uploading notes.");
    var token = GetBearerToken(context)!;
    using (var workspaceResponse = await store.GetAsync(workspaceId, token, cancellationToken))
    {
        if (!workspaceResponse.IsSuccessStatusCode) return await ForwardResponse(workspaceResponse);
        var workspaceRows = await workspaceResponse.Content.ReadFromJsonAsync<JsonElement[]>(cancellationToken);
        if (workspaceRows is not { Length: > 0 }) return Results.NotFound("Workspace not found.");
    }
    var files = form.Files.GetFiles("files");
    if (files.Count is < 1 or > 10)
        return Results.BadRequest("Choose between one and ten files at a time.");
    if (files.Sum(file => file.Length) > 60 * 1024 * 1024)
        return Results.BadRequest("The combined upload must be 60 MB or smaller.");

    try
    {
        var documents = new List<object>(files.Count);
        foreach (var file in files)
        {
            var extracted = await extractor.ExtractAsync(file, cancellationToken);
            documents.Add(new
            {
                text = extracted.Text,
                sourceType = extracted.SourceType,
                fileName = Path.GetFileName(file.FileName)
            });
        }
        return Results.Ok(new { documents });
    }
    catch (InvalidDataException exception)
    {
        return Results.BadRequest(new { message = exception.Message });
    }
    catch (DocumentToolsUnavailableException exception)
    {
        return Results.Problem(exception.Message, statusCode: StatusCodes.Status503ServiceUnavailable);
    }
});

app.MapPost("/api/voice-notes/transcribe", async (
    HttpRequest request,
    HttpContext context,
    WorkspaceStore store,
    GeminiNotesAssistant assistant,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    if (GetBearerToken(context) is not { } token) return Results.Unauthorized();
    if (!request.HasFormContentType) return Results.BadRequest("Choose an audio recording to transcribe.");

    var form = await request.ReadFormAsync(cancellationToken);
    if (!Guid.TryParse(form["workspaceId"], out var workspaceId))
        return Results.BadRequest("Choose a workspace before transcribing audio.");
    using (var workspaceResponse = await store.GetAsync(workspaceId, token, cancellationToken))
    {
        if (!workspaceResponse.IsSuccessStatusCode) return await ForwardResponse(workspaceResponse);
        var workspaceRows = await workspaceResponse.Content.ReadFromJsonAsync<JsonElement[]>(cancellationToken);
        if (workspaceRows is not { Length: > 0 }) return Results.NotFound("Workspace not found.");
    }

    var audio = form.Files.GetFile("audio");
    if (audio is null || audio.Length == 0) return Results.BadRequest("Choose an audio recording to transcribe.");
    const long maximumAudioBytes = 20 * 1024 * 1024;
    if (audio.Length > maximumAudioBytes) return Results.BadRequest("Audio files must be 20 MB or smaller.");

    var extension = Path.GetExtension(audio.FileName).ToLowerInvariant();
    var mimeType = extension switch
    {
        ".webm" => "audio/webm",
        ".mp3" => "audio/mpeg",
        ".wav" => "audio/wav",
        ".m4a" => "audio/mp4",
        ".mp4" => "audio/mp4",
        ".mpeg" => "audio/mpeg",
        ".mpga" => "audio/mpeg",
        ".ogg" => "audio/ogg",
        ".flac" => "audio/flac",
        ".aac" => "audio/aac",
        _ => null
    };
    if (mimeType is null)
        return Results.BadRequest("Use a WebM, MP3, WAV, M4A, MP4, OGG, FLAC, or AAC audio file.");

    try
    {
        await using var stream = new MemoryStream();
        await audio.CopyToAsync(stream, cancellationToken);
        var transcript = await assistant.TranscribeAudioAsync(Convert.ToBase64String(stream.ToArray()), mimeType, cancellationToken);
        return Results.Ok(new { transcript, fileName = Path.GetFileName(audio.FileName) });
    }
    catch (GeminiAssistantException exception)
    {
        return Results.Problem(exception.Message, statusCode: (int)exception.StatusCode);
    }
});

app.MapPost("/api/notes/tidy", (HttpContext context, TidyNotesRequest request) =>
{
    if (GetBearerToken(context) is null) return Results.Unauthorized();
    if (request.Content is null) return Results.BadRequest("Enter some notes to tidy.");
    if (request.Content.Length > 100_000) return Results.BadRequest("Notes must be 100,000 characters or fewer.");
    return Results.Ok(new { content = NotesTextTools.Tidy(request.Content) });
});

app.MapPost("/api/notes/make-readable", async (
    HttpContext context,
    MakeReadableNotesRequest request,
    GeminiNotesAssistant assistant,
    CancellationToken cancellationToken) =>
{
    if (GetBearerToken(context) is null) return Results.Unauthorized();
    if (string.IsNullOrWhiteSpace(request.Content)) return Results.BadRequest("Enter some notes to rewrite.");
    if (request.Content.Length > 100_000) return Results.BadRequest("Notes must be 100,000 characters or fewer.");

    try
    {
        var content = await assistant.MakeReadableAsync(request.Content, cancellationToken);
        return Results.Ok(new { content });
    }
    catch (GeminiAssistantException exception)
    {
        return Results.Problem(exception.Message, statusCode: (int)exception.StatusCode);
    }
});

app.MapPost("/api/workspaces/{id:guid}/summaries", async (
    HttpContext context,
    Guid id,
    SummarizeNotesRequest request,
    WorkspaceStore store,
    GeminiNotesAssistant assistant,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    if (request.NoteIds is null) return Results.BadRequest("Select between one and eight notes to summarize.");
    var noteIds = request.NoteIds.Distinct().ToArray();
    if (noteIds.Length is < 1 or > 8)
        return Results.BadRequest("Select between one and eight notes to summarize.");
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    using var selectedResponse = await store.GetNotesAsync(id, noteIds, token, cancellationToken);
    if (!selectedResponse.IsSuccessStatusCode) return await ForwardResponse(selectedResponse);
    var selectedNotes = await selectedResponse.Content.ReadFromJsonAsync<WorkspaceNoteRecord[]>(cancellationToken);
    if (selectedNotes is null || selectedNotes.Length != noteIds.Length)
        return Results.NotFound("One or more selected notes could not be found in this workspace.");

    AiNotesResult result;
    try
    {
        result = await assistant.SummarizeAsync(selectedNotes
            .Select(note => new NoteText(note.Title, note.Content)).ToArray(), cancellationToken);
    }
    catch (GeminiAssistantException exception)
    {
        return Results.Problem(exception.Message, statusCode: (int)exception.StatusCode);
    }

    var title = selectedNotes.Length == 1
        ? $"Summary: {selectedNotes[0].Title}"
        : $"Summary of {selectedNotes.Length} notes";
    using var savedSummary = await store.CreateNoteAsync(
        id, title, GeminiNotesAssistant.BuildSavedNoteContent(result), "summary", null, token, cancellationToken);
    if (!savedSummary.IsSuccessStatusCode) return await ForwardResponse(savedSummary);
    var savedNotes = await savedSummary.Content.ReadFromJsonAsync<WorkspaceNoteRecord[]>(cancellationToken);
    if (savedNotes is not { Length: > 0 })
        return Results.Problem("The summary was generated but could not be saved.", statusCode: 502);
    return Results.Ok(new
    {
        note = new
        {
            id = savedNotes[0].Id,
            workspace_id = savedNotes[0].WorkspaceId,
            title = savedNotes[0].Title,
            content = savedNotes[0].Content,
            source_type = "summary",
            source_file_name = (string?)null,
            created_at = savedNotes[0].CreatedAt,
            updated_at = savedNotes[0].UpdatedAt
        },
        summary = result.Summary,
        additionalContext = result.AdditionalContext,
        resources = result.Resources ?? []
    });
});

app.MapPost("/api/workspaces/{id:guid}/activities", async (
    HttpContext context,
    Guid id,
    CreateStudyActivityRequest request,
    WorkspaceStore store,
    GeminiNotesAssistant assistant,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var noteIds = request.NoteIds?.Distinct().ToArray();
    if (noteIds is null || noteIds.Length is < 1 or > 8)
        return Results.BadRequest("Select between one and eight notes to create an activity.");
    if (request.ItemCount is < 1 or > 20)
        return Results.BadRequest("Choose between one and twenty questions or cards.");
    if (request.Type is not ("quiz" or "exercise" or "flashcards" or "mock-exam"))
        return Results.BadRequest("Choose a quiz, exercise, flashcards, or mock exam.");
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();
    using var selectedResponse = await store.GetNotesAsync(id, noteIds, token, cancellationToken);
    if (!selectedResponse.IsSuccessStatusCode) return await ForwardResponse(selectedResponse);
    var selectedNotes = await selectedResponse.Content.ReadFromJsonAsync<WorkspaceNoteRecord[]>(cancellationToken);
    if (selectedNotes is null || selectedNotes.Length != noteIds.Length)
        return Results.NotFound("One or more selected notes could not be found in this workspace.");
    try
    {
        var result = await assistant.CreateActivityAsync(
            selectedNotes.Select(note => new NoteText(note.Title, note.Content)).ToArray(),
            request.Type, request.ItemCount, request.SearchWeb, cancellationToken);
        return Results.Ok(result);
    }
    catch (GeminiAssistantException exception)
    {
        return Results.Problem(exception.Message, statusCode: (int)exception.StatusCode);
    }
});

app.MapDelete("/api/workspaces/{id:guid}", async (
    HttpContext context,
    Guid id,
    WorkspaceStore store,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    using var response = await store.DeleteAsync(id, token, cancellationToken);
    if (response.StatusCode == System.Net.HttpStatusCode.BadRequest)
        return Results.Conflict("Keep at least one workspace in each mode.");
    return response.IsSuccessStatusCode ? Results.NoContent() : await ForwardResponse(response);
});

app.Run();

static string? GetBearerToken(HttpContext context)
{
    var authorization = context.Request.Headers.Authorization.ToString();
    return authorization.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
        ? authorization[7..].Trim()
        : null;
}

static async Task<IResult> ForwardResponse(HttpResponseMessage response)
{
    var body = await response.Content.ReadAsStringAsync();
    var contentType = response.Content.Headers.ContentType?.MediaType ?? "application/json";
    return Results.Content(body, contentType, statusCode: (int)response.StatusCode);
}

static IResult SupabaseConfigurationProblem() => Results.Problem(
    "The ASP.NET Core API is missing Supabase settings. Set Supabase__Url and Supabase__PublishableKey in the API process environment, then restart it.",
    statusCode: 503);

static string? ValidateNote(string? title, string? content)
{
    if (string.IsNullOrWhiteSpace(title) || title.Trim().Length > 120)
        return "Give this note a title between 1 and 120 characters.";
    if (string.IsNullOrWhiteSpace(content)) return "Add some note text before saving.";
    if (content.Length > 100_000) return "Notes must be 100,000 characters or fewer.";
    return null;
}

static string? ValidateTask(string? title, string? details, string? actionItems, DateOnly? deadlineDate, string priority, int progress)
{
    if (string.IsNullOrWhiteSpace(title) || title.Trim().Length > 120)
        return "Give this task a title between 1 and 120 characters.";
    if ((details?.Length ?? 0) > 10_000 || (actionItems?.Length ?? 0) > 10_000)
        return "Task details and instructions must be 10,000 characters or fewer.";
    if (deadlineDate is null) return "Choose a deadline date.";
    if (deadlineDate.Value < DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1)))
        return "The deadline cannot be in the past.";
    if (priority is not ("low" or "medium" or "high" or "urgent"))
        return "Choose a task priority: low, medium, high, or urgent.";
    if (progress is < 0 or > 100) return "Progress must be between 0 and 100.";
    return null;
}

static bool TryValidateScheduleItem(SaveScheduleItemRequest request, out TimeOnly startTime, out TimeOnly endTime, out string? error)
{
    startTime = default;
    endTime = default;
    error = null;
    if (string.IsNullOrWhiteSpace(request.Title) || request.Title.Trim().Length > 120)
        error = "Give this timetable item a name between 1 and 120 characters.";
    else if ((request.Details?.Length ?? 0) > 4000 || (request.Location?.Length ?? 0) > 160)
        error = "Timetable details must be 4,000 characters or fewer and location 160 characters or fewer.";
    else if (request.Weekday is < 0 or > 6)
        error = "Choose a day of the week.";
    else if (!TimeOnly.TryParseExact(request.StartTime, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out startTime)
        || !TimeOnly.TryParseExact(request.EndTime, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out endTime))
        error = "Choose valid start and end times.";
    else if (endTime <= startTime)
        error = "The end time must be after the start time.";
    return error is null;
}

static bool TryValidateMeeting(SaveMeetingRequest request, out MeetingFields meeting, out string? error)
{
    meeting = default!;
    error = null;
    if (string.IsNullOrWhiteSpace(request.Title) || request.Title.Trim().Length > 160) error = "Give the meeting a title between 1 and 160 characters.";
    else if (request.StartsAt is null || request.EndsAt is null) error = "Choose a start and end time.";
    else if (request.EndsAt <= request.StartsAt) error = "The end time must be after the start time.";
    else if ((request.Agenda?.Length ?? 0) > 20_000 || (request.Minutes?.Length ?? 0) > 30_000) error = "Agenda must be 20,000 characters or fewer and minutes 30,000 characters or fewer.";
    else if ((request.AttendeeName?.Length ?? 0) > 120 || (request.AttendeeEmail?.Length ?? 0) > 254 || (request.GoogleMeetUrl?.Length ?? 0) > 500) error = "Meeting contact and link fields are too long.";
    if (error is null)
        meeting = new MeetingFields(request.Title!.Trim(), request.AttendeeName?.Trim() ?? "", request.AttendeeEmail?.Trim() ?? "", request.StartsAt!.Value, request.EndsAt!.Value, request.GoogleMeetUrl?.Trim() ?? "", request.Agenda?.Trim() ?? "", request.Minutes?.Trim() ?? "");
    return error is null;
}

public sealed record CreateWorkspaceRequest(string Mode, string Name);
public sealed record SaveProgressRequest(JsonElement Progress);
public sealed record SaveTaskRequest(string? Title, string? Details, string? ActionItems,
    DateOnly? DeadlineDate, int Progress, bool Completed = false, string? Priority = "medium");
public sealed record SaveScheduleItemRequest(string? Title, string? Details, int Weekday,
    string? StartTime, string? EndTime, string? Location);
public sealed record SaveNoteRequest(string? Title, string? Content, string? SourceType, string? SourceFileName);
public sealed record UpdateNoteRequest(string? Title, string? Content);
public sealed record TidyNotesRequest(string? Content);
public sealed record MakeReadableNotesRequest(string? Content);
public sealed record SummarizeNotesRequest(Guid[]? NoteIds);
public sealed record CreateStudyActivityRequest(Guid[]? NoteIds, string? Type, int ItemCount, bool SearchWeb);
public sealed record SaveMeetingRequest(string? Title, string? AttendeeName, string? AttendeeEmail, DateTimeOffset? StartsAt, DateTimeOffset? EndsAt, string? GoogleMeetUrl, string? Agenda, string? Minutes);
public sealed record AnalyzeMeetingRequest(string? Minutes);
public sealed record MeetingFields(string Title, string AttendeeName, string AttendeeEmail, DateTimeOffset StartsAt, DateTimeOffset EndsAt, string GoogleMeetUrl, string Agenda, string Minutes);
public sealed record WorkspaceNoteRecord(
    Guid Id,
    [property: JsonPropertyName("workspace_id")] Guid WorkspaceId,
    string Title,
    string Content,
    [property: JsonPropertyName("source_type")] string SourceType,
    [property: JsonPropertyName("source_file_name")] string? SourceFileName,
    [property: JsonPropertyName("created_at")] DateTimeOffset CreatedAt,
    [property: JsonPropertyName("updated_at")] DateTimeOffset UpdatedAt);

public partial class Program { }
