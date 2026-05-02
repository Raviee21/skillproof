<?php

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

if (!isset($_SESSION["userId"])) {
    header("Content-Type: application/json");
    echo json_encode(array(
        "success" => false,
        "message" => "Access token required"
    ));
    exit;
}
?>
