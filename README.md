# Deadline Buddy — Student Study Planner

A lightweight, responsive web application built with vanilla HTML, CSS, and JavaScript to help students organize coursework, manage subjects, and track assignment deadlines without missing due dates.

## Features

### Dashboard Overview
- **Live Workload Summary:** Displays real-time counts for **Total**, **Pending**, **In Progress**, **Completed**, and **Overdue** assignments.
- **Completion Progress Bar:** Automatically calculates and visualizes overall coursework completion percentage.
- **Quick Lists:** Highlights your next 5 **Upcoming Deadlines** and 5 **Recently Added** tasks.

### Assignment Management
- **Full CRUD Support:** Create, edit, and delete assignments using an accessible modal form with field validation and character counters.
- **Smart Deadline Badges:** Automatically labels tasks as *Overdue*, *Due Today*, *Due Tomorrow*, *Upcoming* (within 7 days), *Later*, or *Completed*.
- **Inline Status Updates:** Change an assignment's status directly from the table without opening the edit modal.
- **Search, Filter & Sort:** Search by title, subject, or notes; filter by status, priority, or subject; and sort by deadline, priority, title, or date added.

### Subject Organization
- **Custom & Quick-Add Subjects:** Add university subjects on the Subjects page, via one-click suggestion chips, or inline while creating an assignment.
- **Safe Deletion:** Tracks how many assignments belong to each subject and prevents deleting subjects that are currently in use.

### Local Storage & JSON Backups
- **Automatic Persistence:** Saves all subjects and assignments directly in your browser using `localStorage`—no account or backend required.
- **Export & Import:** Download your data as a timestamped `.json` backup file or restore from a previous backup with built-in file validation.

### Responsive & Accessible Design
- **Mobile-Friendly Layout:** Includes a slide-out navigation drawer and responsive table cards for smaller screens.
- **Keyboard Support:** Supports `Escape` to close modals and visible focus outlines for keyboard navigation.

## Project Structure

```text
Deadline_Buddy/
├── index.html      # Main HTML structure and views (Dashboard, Assignments, Subjects, Settings)
├── style.css       # Layout, theme variables, components, and responsive media queries
├── app.js          # Application state, localStorage logic, filtering, validation, and DOM rendering
├── Logo.svg        # Application brand logo
└── README.md       # Project documentation
