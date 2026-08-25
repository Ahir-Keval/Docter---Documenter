import os
import re

def update_file(path, replacements, regex_replacements=None):
    if not os.path.exists(path):
        return
    with open(path, 'r') as f:
        content = f.read()
    
    for old, new in replacements:
        content = content.replace(old, new)
        
    if regex_replacements:
        for pattern, repl in regex_replacements:
            content = re.sub(pattern, repl, content)
            
    with open(path, 'w') as f:
        f.write(content)

base_dir = '/home/odoo/Home/AI Document Formatter/frontend/src'

update_file(f'{base_dir}/pages/TemplatePage.tsx', [
    ("badge: '✨ Recommended',", "badge: 'Recommended',"),
    ("badgeColor: '#7C3AED',", ""),
    ("badge: '🎓 APA 7',", "badge: 'APA 7',"),
    ("badgeColor: '#D97706',", ""),
    ("badge: '⚡ IEEE',", "badge: 'IEEE',"),
    ("badgeColor: '#DC2626',", ""),
    ("badge: '📚 MLA 9',", "badge: 'MLA 9',"),
    ("badgeColor: '#059669',", ""),
    ("iconColor: '#7C3AED',", "iconColor: 'var(--text-main)',"),
    ("iconColor: '#2563EB',", "iconColor: 'var(--text-main)',"),
    ("iconColor: '#D97706',", "iconColor: 'var(--text-main)',"),
    ("iconColor: '#DC2626',", "iconColor: 'var(--text-main)',"),
    ("iconColor: '#059669',", "iconColor: 'var(--text-main)',"),
    ("iconColor: '#4F46E5',", "iconColor: 'var(--text-main)',"),
    ("iconBg: 'rgba(124, 58, 237, 0.12)',", "iconBg: 'var(--bg-panel)',"),
    ("iconBg: 'rgba(37, 99, 235, 0.10)',", "iconBg: 'var(--bg-panel)',"),
    ("iconBg: 'rgba(217, 119, 6, 0.10)',", "iconBg: 'var(--bg-panel)',"),
    ("iconBg: 'rgba(220, 38, 38, 0.10)',", "iconBg: 'var(--bg-panel)',"),
    ("iconBg: 'rgba(5, 150, 105, 0.10)',", "iconBg: 'var(--bg-panel)',"),
    ("iconBg: 'rgba(79, 70, 229, 0.10)',", "iconBg: 'var(--bg-panel)',"),
    ("borderColor: isSelected\n                    ? (tmpl.iconColor || 'var(--accent)')", "borderColor: isSelected\n                    ? 'var(--accent)'"),
    ("? `0 8px 24px ${tmpl.iconColor}22`", "? `0 8px 24px var(--accent-subtle)`"),
    ("color: tmpl.iconColor,", "color: 'var(--accent)',"),
    ("backgroundColor: tmpl.badgeColor,", "backgroundColor: 'var(--bg-panel)',\n                    color: 'var(--text-muted)',\n                    border: '1px solid var(--border)',"),
    ("color: 'white',\n                    padding: '0.2rem 0.6rem',", "padding: '0.2rem 0.6rem',"),
    ("color: isSelected ? tmpl.iconColor : undefined", "color: isSelected ? 'var(--accent)' : undefined"),
    ("borderColor: isSelected ? `${tmpl.iconColor}44` : 'transparent',", "borderColor: isSelected ? 'var(--accent-subtle)' : 'transparent',"),
    ("backgroundColor: 'rgba(124, 58, 237, 0.06)',", "backgroundColor: 'var(--bg-panel)',"),
    ("border: '1px solid rgba(124, 58, 237, 0.25)',", "border: '1px solid var(--border)',"),
    ("color=\"#7C3AED\"", "color=\"var(--text-main)\""),
    ("color: '#7C3AED',", "color: 'var(--text-main)',"),
    ("color: '#059669', borderColor: '#059669'", "color: 'var(--text-main)', borderColor: 'var(--border)'"),
    ("⚡ Quick Format", "Quick Format")
])

update_file(f'{base_dir}/pages/LoginPage.tsx', [
    ("background: 'linear-gradient(135deg, var(--primary), var(--accent))',", "background: 'var(--primary)',"),
    ("boxShadow: '0 8px 24px rgba(99,102,241,0.35)',", "boxShadow: 'var(--shadow-md)',")
])

update_file(f'{base_dir}/pages/RegisterPage.tsx', [
    ("background: 'linear-gradient(135deg, var(--primary), var(--accent))',", "background: 'var(--primary)',"),
    ("boxShadow: '0 8px 24px rgba(99,102,241,0.35)',", "boxShadow: 'var(--shadow-md)',")
])

update_file(f'{base_dir}/components/InteractiveStorytelling.tsx', [
    ("⚡ INTERACTIVE PIPELINE TOUR • STAGE {activeStage} OF 7", "Pipeline Overview  ·  Step {activeStage} of 7"),
    ("boxShadow: activeStage === stg.id ? '0 4px 12px rgba(59,130,246,0.3)' : 'none'", "boxShadow: 'none'"),
    ("backgroundColor: ocrLabels.includes(label) ? 'rgba(59,130,246,0.12)' : 'var(--bg-panel)',", "backgroundColor: 'var(--bg-panel)',"),
    ("color: ocrLabels.includes(label) ? 'var(--accent)' : 'var(--text-muted)',", "color: ocrLabels.includes(label) ? 'var(--text-main)' : 'var(--text-muted)',"),
    ("border: `1px solid ${activeStage === stg.id ? 'var(--accent)' : 'var(--border)'}`,", "border: `2px solid ${activeStage === stg.id ? 'var(--accent)' : 'transparent'}`,")
])

update_file(f'{base_dir}/components/Footer.tsx', [
    ("backgroundColor: 'white',", "backgroundColor: 'var(--bg-panel)',"),
    ("color=\"var(--accent)\" fill=\"var(--accent)\"", "color=\"var(--error)\" fill=\"var(--error)\"")
])

update_file(f'{base_dir}/pages/ProfilePage.tsx', [
    ("background: 'linear-gradient(135deg, #0EA5E9, #7C3AED)',", "background: 'var(--primary)',")
])

print("Patch applied")
