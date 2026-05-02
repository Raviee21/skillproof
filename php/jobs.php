<?php

session_start();
header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
header("Access-Control-Allow-Credentials: true");

if ($_SERVER["REQUEST_METHOD"] == "OPTIONS") {
    http_response_code(200);
    exit;
}

include "db.php";

$method    = $_SERVER["REQUEST_METHOD"];
$jobId     = isset($_GET["id"]) ? intval($_GET["id"]) : 0;
$showMine  = isset($_GET["my"]) ? $_GET["my"]         : "";

if ($method == "GET") {
    if ($jobId > 0) {
        $stmt = $conn->prepare(
            "SELECT j.*, u.name AS company_name
             FROM jobs j
             JOIN users u ON j.company_id = u.id
             WHERE j.id=?"
        );
        $stmt->bind_param("i", $jobId);
        $stmt->execute();
        $result = $stmt->get_result();
        $job = mysqli_fetch_assoc($result);

        if (!$job) {
            echo json_encode(array("success" => false, "message" => "Job not found"));
            exit;
        }

        if (isset($job["required_skills"]) && $job["required_skills"] && is_string($job["required_skills"])) {
            $job["required_skills"] = json_decode($job["required_skills"], true);
        }
        echo json_encode(array("success" => true, "job" => $job));
        exit;
    }

    if ($showMine == "1") {
        include "auth_check.php";
        $loggedInUserId = $_SESSION["userId"];

        $stmt = $conn->prepare(
            "SELECT j.*,
                    (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS application_count
             FROM jobs j
             WHERE j.company_id=?
               AND j.is_active = 1
             ORDER BY j.created_at DESC"
        );
        $stmt->bind_param("i", $loggedInUserId);
        $stmt->execute();
        $result = $stmt->get_result();
        $jobs = array();
        while ($row = mysqli_fetch_assoc($result)) {
            if ($row["required_skills"] && is_string($row["required_skills"])) {
                $row["required_skills"] = json_decode($row["required_skills"], true);
            }
            $jobs[] = $row;
        }
        echo json_encode(array("success" => true, "jobs" => $jobs));
        exit;
    }

    $result = mysqli_query($conn,
        "SELECT j.*, u.name AS company_name, u.email AS company_email, u.avatar_url AS company_avatar
         FROM jobs j
         JOIN users u ON j.company_id = u.id
         WHERE j.is_active = 1
           AND (j.deadline IS NULL OR j.deadline >= CURDATE())
         ORDER BY j.created_at DESC"
    );
    $jobs = array();
    while ($row = mysqli_fetch_assoc($result)) {
        if ($row["required_skills"] && is_string($row["required_skills"])) {
            $row["required_skills"] = json_decode($row["required_skills"], true);
        }
        $jobs[] = $row;
    }
    echo json_encode(array("success" => true, "jobs" => $jobs));
    exit;
}

if ($method == "POST") {
    include "auth_check.php";
    $loggedInUserId = $_SESSION["userId"];
    $userRole       = $_SESSION["role"];

    if ($userRole != "recruiter") {
        echo json_encode(array("success" => false, "message" => "Insufficient permissions"));
        exit;
    }

    $body = json_decode(file_get_contents("php://input"), true);

    $title            = isset($body["title"])            ? trim($body["title"])            : "";
    $description      = isset($body["description"])      ? trim($body["description"])      : "";
    $required_skills  = isset($body["required_skills"])  ? $body["required_skills"]        : array();
    $skill_level      = isset($body["skill_level"])      ? trim($body["skill_level"])      : "intermediate";

    $location         = isset($body["location"])         ? trim($body["location"])         : "";
    $job_type         = isset($body["job_type"])          ? trim($body["job_type"])          : "full-time";
    $deadline         = isset($body["deadline"])          ? trim($body["deadline"])          : "";

    if ($title == "" || $description == "") {
        echo json_encode(array("success" => false, "message" => "Title and description required"));
        exit;
    }

    $skillsJson    = json_encode($required_skills);
    $deadlineValue = ($deadline != "") ? $deadline : null;
    $isActive      = 1;

    $stmt = $conn->prepare("INSERT INTO jobs
            (company_id, title, description, required_skills, skill_level,
             location, job_type, deadline, is_active)
            VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?)");
    $stmt->bind_param("isssssssi", $loggedInUserId, $title, $description, $skillsJson, $skill_level, $location, $job_type, $deadlineValue, $isActive);
    $stmt->execute();

    echo json_encode(array("success" => true, "message" => "Job posted"));
    exit;
}

if ($method == "PUT") {
    include "auth_check.php";
    $loggedInUserId = $_SESSION["userId"];
    $userRole       = $_SESSION["role"];

    if ($userRole != "recruiter") {
        echo json_encode(array("success" => false, "message" => "Insufficient permissions"));
        exit;
    }

    $body = json_decode(file_get_contents("php://input"), true);
    
    $title            = isset($body["title"])            ? trim($body["title"])            : "";
    $description      = isset($body["description"])      ? trim($body["description"])      : "";
    $required_skills  = isset($body["required_skills"])  ? $body["required_skills"]        : array();
    $deadline         = isset($body["deadline"])          ? trim($body["deadline"])          : "";

    $skillsJson    = json_encode($required_skills);
    $deadlineValue = ($deadline != "") ? $deadline : null;

    $stmt = $conn->prepare("UPDATE jobs SET 
            title = ?, 
            description = ?, 
            required_skills = ?, 
            deadline = ? 
            WHERE id = ? AND company_id = ?");
    $stmt->bind_param("ssssii", $title, $description, $skillsJson, $deadlineValue, $jobId, $loggedInUserId);
    
    if ($stmt->execute()) {
        echo json_encode(array("success" => true, "message" => "Job updated successfully"));
    } else {
        echo json_encode(array("success" => false, "message" => "Failed to update job"));
    }
    exit;
}

if ($method == "DELETE") {
    include "auth_check.php";
    $loggedInUserId = $_SESSION["userId"];
    $userRole       = $_SESSION["role"];

    if ($userRole != "recruiter") {
        echo json_encode(array("success" => false, "message" => "Insufficient permissions"));
        exit;
    }

    $stmt = $conn->prepare("UPDATE jobs SET is_active = 0 WHERE id=? AND company_id=?");
    $stmt->bind_param("ii", $jobId, $loggedInUserId);
    $stmt->execute();

    echo json_encode(array("success" => true, "message" => "Job removed"));
    exit;
}

echo json_encode(array("success" => false, "message" => "Invalid request method"));
mysqli_close($conn);
?>
