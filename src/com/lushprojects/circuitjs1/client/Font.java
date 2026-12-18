/*    
    Copyright (C) Paul Falstad and Iain Sharp
    
    This file is part of CircuitJS1.

    CircuitJS1 is free software: you can redistribute it and/or modify
    it under the terms of the GNU General Public License as published by
    the Free Software Foundation, either version 2 of the License, or
    (at your option) any later version.

    CircuitJS1 is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU General Public License for more details.

    You should have received a copy of the GNU General Public License
    along with CircuitJS1.  If not, see <http://www.gnu.org/licenses/>.
*/

package com.lushprojects.circuitjs1.client;



class Font {
	static final int BOLD=1;
	// Canvas cannot inherit a CSS variable directly. Resolve the UI font once.
	static final String UI_FAMILY = readUiFamily();

	private static native String readUiFamily() /*-{
		return $wnd.getComputedStyle($doc.body).fontFamily || "system-ui, sans-serif";
	}-*/;
	
	String fontname;
	int size;
	
	public Font(String name, int style, int size){
		String styleStr="normal ";
		if ("SansSerif".equals(name) || "normal".equals(name))
			name = UI_FAMILY;
		if ((style & BOLD) !=0)
			styleStr="bold ";
		fontname=styleStr+size+"px "+name;
		this.size=size;
	}
}