<?php
$conn = mysqli_connect('localhost', 'root', '', 'skillproof');
if (!$conn) {
    header('Content-Type: application/json');
    echo json_encode(array('success' => false, 'message' => 'Database connection failed'));
    exit;
}
?>
