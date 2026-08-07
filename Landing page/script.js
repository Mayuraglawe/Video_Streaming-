function toggleAccordion(id) {
    const content = document.getElementById('content-' + id);
    const icon = document.getElementById('icon-' + id);
    
    // Close all others
    document.querySelectorAll('.accordion-content').forEach(el => {
        if (el.id !== 'content-' + id) el.classList.remove('open');
    });
    document.querySelectorAll('.accordion-icon').forEach(el => {
        if (el.id !== 'icon-' + id) el.classList.remove('open');
    });

    // Toggle current
    content.classList.toggle('open');
    icon.classList.toggle('open');
}
