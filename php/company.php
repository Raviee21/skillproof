<?php

session_start();
header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");
header("Access-Control-Allow-Methods: GET, OPTIONS");
header("Access-Control-Allow-Credentials: true");

if ($_SERVER["REQUEST_METHOD"] == "OPTIONS") {
    http_response_code(200);
    exit;
}

include "db.php";

$method = $_SERVER["REQUEST_METHOD"];
$companyId = isset($_GET["id"]) ? intval($_GET["id"]) : 0;

if ($method == "GET") {
    if ($companyId == 0) {
        echo json_encode(array("success" => false, "message" => "Company ID required"));
        exit;
    }

    $stmt = $conn->prepare("SELECT id, name, email, avatar_url, bio, github_username, created_at FROM users WHERE id=? AND role='recruiter'");
    $stmt->bind_param("i", $companyId);
    $stmt->execute();
    $result = $stmt->get_result();
    $company = $result->fetch_assoc();

    if (!$company) {
        echo json_encode(array("success" => false, "message" => "Company not found"));
        exit;
    }

    $stmtJobs = $conn->prepare("SELECT j.*, u.name AS company_name, u.avatar_url AS company_avatar FROM jobs j JOIN users u ON j.company_id = u.id WHERE j.company_id=? AND j.is_active = 1 AND (j.deadline IS NULL OR j.deadline >= CURDATE()) ORDER BY j.created_at DESC");
    $stmtJobs->bind_param("i", $companyId);
    $stmtJobs->execute();
    $jobsResult = $stmtJobs->get_result();
    
    $jobs = array();
    while ($row = $jobsResult->fetch_assoc()) {
        if ($row["required_skills"] && is_string($row["required_skills"])) {
            $row["required_skills"] = json_decode($row["required_skills"], true);
        }
        $jobs[] = $row;
    }

    $company["jobs"] = $jobs;

    echo json_encode(array("success" => true, "company" => $company));
    exit;
}

echo json_encode(array("success" => false, "message" => "Invalid request method"));
mysqli_close($conn);
?>
