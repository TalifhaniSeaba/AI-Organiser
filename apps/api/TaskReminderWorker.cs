using System.Net;
using System.Net.Mail;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Serialization;

namespace AIOrganiser.Api;

public sealed class TaskReminderWorker(
    IHttpClientFactory clients,
    IConfiguration configuration,
    ILogger<TaskReminderWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await SendDueRemindersAsync(stoppingToken);
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                logger.LogError(exception, "Task reminder run failed.");
            }

            await Task.Delay(TimeSpan.FromMinutes(10), stoppingToken);
        }
    }

    private async Task SendDueRemindersAsync(CancellationToken cancellationToken)
    {
        var url = configuration["Supabase:Url"]?.TrimEnd('/');
        var key = configuration["Supabase:ServiceRoleKey"];
        var host = configuration["Email:SmtpHost"];
        var from = configuration["Email:From"];
        if (string.IsNullOrWhiteSpace(url) || string.IsNullOrWhiteSpace(key)
            || string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(from)) return;

        var zoneId = configuration["Email:TimeZoneId"] ?? "Africa/Johannesburg";
        var zone = TimeZoneInfo.FindSystemTimeZoneById(zoneId);
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, zone).DateTime);
        var date = today.AddDays(2);
        using var request = new HttpRequestMessage(HttpMethod.Get,
            $"{url}/rest/v1/workspace_tasks?select=id,title,deadline_date,recipient_email&deadline_date=eq.{date:yyyy-MM-dd}&completed=eq.false&reminder_sent_at=is.null");
        request.Headers.TryAddWithoutValidation("apikey", key);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
        using var response = await clients.CreateClient().SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            logger.LogWarning("Could not load tasks for deadline reminders. Supabase returned {StatusCode}.", response.StatusCode);
            return;
        }

        var tasks = await response.Content.ReadFromJsonAsync<ReminderTask[]>(cancellationToken);
        foreach (var task in tasks ?? [])
        {
            try
            {
                using var mail = new MailMessage(from, task.RecipientEmail)
                {
                    Subject = $"Task deadline in two days: {task.Title}",
                    Body = $"Reminder: \"{task.Title}\" is due on {task.DeadlineDate:yyyy-MM-dd}. Open Focus Flow to review the task and its instructions.",
                    IsBodyHtml = false
                };
                using var smtp = new SmtpClient(host, configuration.GetValue("Email:SmtpPort", 587))
                {
                    EnableSsl = configuration.GetValue("Email:EnableSsl", true),
                    Timeout = 15000
                };
                var username = configuration["Email:SmtpUsername"];
                var password = configuration["Email:SmtpPassword"];
                if (!string.IsNullOrWhiteSpace(username)) smtp.Credentials = new NetworkCredential(username, password);
                await smtp.SendMailAsync(mail, cancellationToken);

                using var update = new HttpRequestMessage(HttpMethod.Patch,
                    $"{url}/rest/v1/workspace_tasks?id=eq.{task.Id}")
                {
                    Content = JsonContent.Create(new { reminder_sent_at = DateTimeOffset.UtcNow })
                };
                update.Headers.TryAddWithoutValidation("apikey", key);
                update.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
                update.Headers.TryAddWithoutValidation("Prefer", "return=minimal");
                using var updateResponse = await clients.CreateClient().SendAsync(update, cancellationToken);
                if (!updateResponse.IsSuccessStatusCode)
                    logger.LogWarning("Reminder sent for task {TaskId}, but its sent marker could not be saved.", task.Id);
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                logger.LogError(exception, "Could not email task reminder for {TaskId}.", task.Id);
            }
        }
    }

    private sealed record ReminderTask(
        Guid Id,
        string Title,
        [property: JsonPropertyName("deadline_date")] DateOnly DeadlineDate,
        [property: JsonPropertyName("recipient_email")] string RecipientEmail);
}
