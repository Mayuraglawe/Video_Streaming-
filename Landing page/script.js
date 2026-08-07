document.addEventListener('DOMContentLoaded', () => {
    
    // Select interactive elements
    const joinCrewBtn = document.querySelector('.btn-primary');
    const startWatchingBtn = document.querySelector('.btn-large');
    const viewArchiveBtn = document.querySelector('.view-all-link');

    // Join Crew Button
    if (joinCrewBtn) {
        joinCrewBtn.addEventListener('click', (e) => {
            e.preventDefault();
            // In a real app, this would open a modal or redirect to /auth/register
            alert('Initiating JOIN_CREW sequence. Redirecting to Auth Service...');
        });
    }

    // Start Watching Button
    if (startWatchingBtn) {
        startWatchingBtn.addEventListener('click', (e) => {
            e.preventDefault();
            // Redirect to login to start watching
            window.location.href = 'login.html';
        });
    }

    // View Full Archive Button
    if (viewArchiveBtn) {
        viewArchiveBtn.addEventListener('click', (e) => {
            e.preventDefault();
            // In a real app, this would redirect to the full library page
            alert('Accessing full catalog archive...');
        });
    }

    // --- Interactive Scribble Background ---
    const canvas = document.createElement('canvas');
    canvas.id = 'scribble-canvas';
    document.body.prepend(canvas);
    
    const ctx = canvas.getContext('2d');
    let width, height;
    
    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = width;
        canvas.height = height;
    }
    
    window.addEventListener('resize', resize);
    resize();

    let isDrawing = false;
    let lastX = 0;
    let lastY = 0;

    window.addEventListener('mousemove', (e) => {
        if (!isDrawing) {
            isDrawing = true;
            lastX = e.clientX;
            lastY = e.clientY;
            return;
        }

        ctx.beginPath();
        ctx.moveTo(lastX, lastY);
        ctx.lineTo(e.clientX, e.clientY);
        
        // Rough sketch style
        ctx.strokeStyle = `rgba(0, 251, 251, ${Math.random() * 0.4 + 0.1})`;
        ctx.lineWidth = Math.random() * 2 + 1;
        ctx.stroke();

        lastX = e.clientX;
        lastY = e.clientY;
    });

    // Fade out effect
    setInterval(() => {
        // We use globalCompositeOperation to slowly fade the lines out
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
        ctx.fillRect(0, 0, width, height);
        ctx.globalCompositeOperation = 'source-over';
    }, 50);

    console.log("Stream Draft landing page initialized. Scribble canvas active.");
});
