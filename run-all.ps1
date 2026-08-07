Write-Host "Starting infrastructure (Docker)..."
docker-compose up -d

Write-Host "Waiting 10 seconds for databases to initialize..."
Start-Sleep -Seconds 10

$services = @(
    "auth-service",
    "catalog-api",
    "upload-service",
    "transcode-worker",
    "thumbnail-worker",
    "notification-service",
    "watch-event-ingestion",
    "analytics-aggregator",
    "recommendation-service",
    "storage-placement"
)

Write-Host "Starting all microservices in separate windows..."

foreach ($service in $services) {
    Write-Host "Launching $service..."
    $command = "cd 'd:\VideoStreaming Platform'; .\mvnw spring-boot:run -pl $service"
    
    # This will open a new PowerShell window for each service
    Start-Process powershell -ArgumentList "-NoExit", "-Command", $command -WindowStyle Normal
    
    # Slight delay to stagger startups and avoid high CPU spike
    Start-Sleep -Seconds 5
}

Write-Host "All services have been launched! You can close this window."
