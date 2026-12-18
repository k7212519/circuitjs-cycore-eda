package com.lushprojects.circuitjs1.client.module;

import com.lushprojects.circuitjs1.client.CirSim;

public class ThemeManager {
	private final CirSim sim;

	public ThemeManager(CirSim sim) {
		this.sim = sim;
	}

	public boolean isWhiteBackground() {
		return sim.getPrintableCheckItem().getState();
	}

	public boolean toggleWhiteBackground() {
		boolean newState = !sim.getPrintableCheckItem().getState();
		sim.getPrintableCheckItem().setState(newState);
		saveTheme();
		sim.repaintPublic();
		return newState;
	}

    public void saveTheme() {
        sim.setOptionInStoragePublic("whiteBackground", isWhiteBackground());
        sim.setOptionInStoragePublic("darkMode", !isWhiteBackground());
        applyTheme();
    }

    public void applyTheme() {
        notifyThemeChanged(!isWhiteBackground());
    }

    // The host page owns the navigation buttons and the project iframe.
    private native void notifyThemeChanged(boolean dark) /*-{
        $doc.body.classList.toggle("dark-mode", dark);
        $wnd.dispatchEvent(new $wnd.CustomEvent("circuit-theme", { detail: dark }));
    }-*/;
}
